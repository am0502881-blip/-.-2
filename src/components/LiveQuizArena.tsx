import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  Square,
  Swords,
  Trophy,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  grantExcellencePoints,
  makeId,
  saveLiveQuizSessionAndAwardWinners,
  syncAllGroupLeaderboards,
} from '../services/platformService';
import type {
  Exam,
  Group,
  LiveQuizSessionSummary,
  PointReward,
  QuestionBankItem,
  Student,
  StudentAchievementState,
} from '../types';

interface LiveLeaderboardRow {
  studentId: string;
  studentName: string;
  groupId?: string;
  score: number;
  correctCount: number;
  answeredCurrent: boolean;
  lastCorrect?: boolean;
  lastPointsEarned?: number;
}

interface RoomSnapshot {
  type: 'room_state';
  pin: string;
  title: string;
  subject: string;
  grade: string;
  status: 'lobby' | 'question' | 'reveal' | 'ended';
  currentIndex: number;
  totalQuestions: number;
  durationSec: number;
  questionStartedAtMs: number;
  answeredCount: number;
  participantCount: number;
  leaderboard: LiveLeaderboardRow[];
  question: {
    id: string;
    prompt: string;
    options: string[];
    points: number;
    correctAnswer?: string;
    explanation?: string;
  } | null;
}

interface LiveQuizArenaProps {
  mode: 'teacher' | 'student';
  // Teacher props
  questionBank?: QuestionBankItem[];
  exams?: Exam[];
  students?: Student[];
  groups?: Group[];
  achievementsList?: StudentAchievementState[];
  pointRewards?: PointReward[];
  liveQuizSessions?: LiveQuizSessionSummary[];
  // Student props
  student?: Student;
  duelFallbackQuestions?: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation?: string;
    subject?: string;
    grade?: string;
  }>;
  // Shared
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh?: () => Promise<void> | void;
}

export const LiveQuizArena: React.FC<LiveQuizArenaProps> = ({
  mode,
  questionBank = [],
  students = [],
  groups = [],
  achievementsList = [],
  pointRewards = [],
  liveQuizSessions = [],
  student,
  duelFallbackQuestions = [],
  onNotify,
  onRefresh,
}) => {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [roomState, setRoomState] = useState<RoomSnapshot | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [savingAwards, setSavingAwards] = useState(false);
  const [awardsSavedPin, setAwardsSavedPin] = useState('');

  // Teacher setup state
  const [quizTitle, setQuizTitle] = useState('تحدي السرعة والتميز');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [durationSec, setDurationSec] = useState(25);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [matchMode, setMatchMode] = useState<'solo' | 'teams' | 'duel_1v1'>('solo');
  const [quickCount, setQuickCount] = useState<5 | 10>(5);

  // Student join state
  const [pinInput, setPinInput] = useState('');
  const [selectedAnswer, setSelectedAnswer] = useState('');

  // Student instant 1v1 duel state (works immediately without waiting for WS room)
  const [duelCount, setDuelCount] = useState<5 | 10>(5);
  const [rivalName, setRivalName] = useState('');
  const [duelActive, setDuelActive] = useState(false);
  const [duelFinished, setDuelFinished] = useState(false);
  const [duelQuestions, setDuelQuestions] = useState<Array<{
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation?: string;
  }>>([]);
  const [duelIdx, setDuelIdx] = useState(0);
  const [duelTimer, setDuelTimer] = useState(20);
  const [duelMyScore, setDuelMyScore] = useState(0);
  const [duelRivalScore, setDuelRivalScore] = useState(0);
  const [duelMyCorrect, setDuelMyCorrect] = useState(0);
  const [duelPicked, setDuelPicked] = useState<string | null>(null);
  const [duelAwarded, setDuelAwarded] = useState(false);

  const objectiveBank = useMemo(() => {
    return questionBank.filter(
      (q) =>
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        q.correctAnswer &&
        (!filterSubject || q.subject === filterSubject) &&
        (!filterGrade || q.grade === filterGrade)
    );
  }, [questionBank, filterSubject, filterGrade]);

  const subjectOptions = useMemo(
    () => Array.from(new Set(questionBank.map((q) => q.subject).filter(Boolean))),
    [questionBank]
  );
  const gradeOptions = useMemo(
    () => Array.from(new Set(questionBank.map((q) => q.grade).filter(Boolean))),
    [questionBank]
  );

  // Clean up WebSocket on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  // Synchronized countdown timer
  useEffect(() => {
    if (!roomState || roomState.status !== 'question' || !roomState.questionStartedAtMs) {
      setTimeLeft(0);
      return;
    }
    const updateTimer = () => {
      const elapsed = Math.floor((Date.now() - roomState.questionStartedAtMs) / 1000);
      setTimeLeft(Math.max(0, roomState.durationSec - elapsed));
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 300);
    return () => window.clearInterval(interval);
  }, [roomState?.status, roomState?.questionStartedAtMs, roomState?.durationSec, roomState?.currentIndex]);

  // Reset selected answer on new question
  useEffect(() => {
    setSelectedAnswer('');
  }, [roomState?.currentIndex, roomState?.status]);

  // Student instant 1v1 duel question pool
  const duelPool = useMemo(() => {
    const fromBank = questionBank
      .filter((q) => Array.isArray(q.options) && q.options.length >= 2 && Boolean(q.correctAnswer))
      .map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options || [],
        correctAnswer: String(q.correctAnswer || ''),
        explanation: q.explanation || '',
      }));
    const fromFallback = duelFallbackQuestions.filter(
      (q) => Array.isArray(q.options) && q.options.length >= 2 && Boolean(q.correctAnswer)
    );
    return fromBank.length > 0 ? fromBank : fromFallback;
  }, [questionBank, duelFallbackQuestions]);

  // Instant 1v1 duel timer countdown
  useEffect(() => {
    if (!duelActive || duelFinished || duelPicked !== null) return;
    const t = window.setInterval(() => {
      setDuelTimer((prev) => {
        if (prev <= 1) {
          setDuelPicked('__TIMEOUT__');
          // Rival gets partial chance to score
          const rivalHit = Math.random() < 0.6;
          if (rivalHit) setDuelRivalScore((s) => s + 110 + Math.floor(Math.random() * 50));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [duelActive, duelFinished, duelPicked, duelIdx]);

  const startInstantDuel = () => {
    if (duelPool.length === 0) {
      onNotify('لا توجد أسئلة موضوعية متاحة حالياً لبدء المبارزة.', 'info');
      return;
    }
    const shuffled = [...duelPool].sort(() => Math.random() - 0.5).slice(0, duelCount);
    setDuelQuestions(shuffled);
    setDuelIdx(0);
    setDuelTimer(20);
    setDuelMyScore(0);
    setDuelRivalScore(0);
    setDuelMyCorrect(0);
    setDuelPicked(null);
    setDuelAwarded(false);
    setDuelFinished(false);
    setDuelActive(true);
  };

  const handleDuelAnswer = (opt: string) => {
    if (duelPicked !== null) return;
    const q = duelQuestions[duelIdx];
    if (!q) return;
    setDuelPicked(opt);
    const isCorrect = opt.trim() === q.correctAnswer.trim();
    if (isCorrect) {
      const pts = 100 + duelTimer * 5;
      setDuelMyScore((s) => s + pts);
      setDuelMyCorrect((c) => c + 1);
    }
    // Calibrated rival response (speed + accuracy)
    const rivalHit = Math.random() < 0.62;
    if (rivalHit) {
      setDuelRivalScore((s) => s + 95 + Math.floor(Math.random() * 75));
    }
  };

  const handleDuelNext = async () => {
    if (duelIdx + 1 >= duelQuestions.length) {
      setDuelFinished(true);
      if (duelMyScore >= duelRivalScore && student && !duelAwarded) {
        setDuelAwarded(true);
        try {
          await grantExcellencePoints({
            studentId: student.id,
            studentName: student.fullName,
            groupId: student.groupIds[0] || '',
            points: 10,
            reason: 'participation',
            reasonLabel: `فوز في مبارزة 1 ضد 1 (${duelQuestions.length} أسئلة)`,
            sourceId: `duel_win_${student.id}_${new Date().toISOString().slice(0, 10)}_${duelQuestions.length}`,
          });
          onNotify('مبروك الفوز في المبارزة! تم منحك +10 نقاط تميز!', 'success');
          if (onRefresh) await onRefresh();
        } catch {
          onNotify('مبروك الفوز في المبارزة! أحسنت الأداء.', 'success');
        }
      }
      return;
    }
    setDuelIdx((i) => i + 1);
    setDuelTimer(20);
    setDuelPicked(null);
  };

  const openWebSocket = async (onOpenSend: (ws: WebSocket, token: string) => void) => {
    const user = auth.currentUser;
    if (!user) {
      onNotify('يرجى تسجيل الدخول أولاً.', 'error');
      return;
    }
    setConnecting(true);
    try {
      const token = await user.getIdToken();
      if (wsRef.current) {
        wsRef.current.close();
      }
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-quiz`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setConnecting(false);
        onOpenSend(ws, token);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'error') {
            onNotify(data.message || 'تعذر تنفيذ العملية في ساحة التحدي.', 'error');
          } else if (data.type === 'room_state') {
            setRoomState(data as RoomSnapshot);
          }
        } catch {
          // ignore malformed payload
        }
      };

      ws.onerror = () => {
        setConnecting(false);
        onNotify('تعذر الاتصال بسيرفر التحدي المباشر.', 'error');
      };

      ws.onclose = () => {
        setConnected(false);
        setConnecting(false);
      };
    } catch (err) {
      setConnecting(false);
      onNotify(err instanceof Error ? err.message : 'فشل الاتصال.', 'error');
    }
  };

  const handleTeacherCreateRoom = async () => {
    const chosen = objectiveBank.filter((q) => selectedQuestionIds.includes(q.id));
    const fallbackSize = matchMode === 'duel_1v1' ? quickCount : 8;
    const list = chosen.length > 0 ? chosen : objectiveBank.slice(0, fallbackSize);
    if (list.length === 0) {
      onNotify('يرجى توفر أسئلة اختيار من متعدد أو صح وخطأ في بنك الأسئلة أولاً.', 'error');
      return;
    }
    const modeTag =
      matchMode === 'teams' ? ' [تحدي فريقين]' : matchMode === 'duel_1v1' ? ' [مبارزة 1×1]' : '';
    setAwardsSavedPin('');
    await openWebSocket((ws, token) => {
      ws.send(
        JSON.stringify({
          type: 'teacher_create_room',
          token,
          title: `${quizTitle.trim() || 'تحدي الحصة المباشر'}${modeTag}`,
          subject: filterSubject || list[0].subject || 'عام',
          grade: filterGrade || list[0].grade || 'عام',
          durationSec,
          questions: list.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            explanation: q.explanation || '',
            points: q.points || 1,
          })),
        })
      );
    });
  };

  const handleStudentJoin = async () => {
    const cleanPin = pinInput.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length !== 6) {
      onNotify('يرجى إدخال رمز المسابقة المكوّن من 6 أرقام.', 'error');
      return;
    }
    if (!student) {
      onNotify('بيانات الطالب غير متاحة.', 'error');
      return;
    }
    await openWebSocket((ws, token) => {
      ws.send(
        JSON.stringify({
          type: 'student_join',
          token,
          pin: cleanPin,
          studentId: student.id,
          studentName: student.fullName,
          groupId: student.groupIds[0] || '',
        })
      );
    });
  };

  const sendWsAction = (payload: Record<string, unknown>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      onNotify('الاتصال بالساحة منقطع، يرجى إعادة المحاولة.', 'error');
      return;
    }
    wsRef.current.send(JSON.stringify(payload));
  };

  const handleSaveResultsAndAward = async () => {
    if (!roomState || savingAwards || awardsSavedPin === roomState.pin) return;
    setSavingAwards(true);
    try {
      const summary: LiveQuizSessionSummary = {
        id: makeId('live'),
        pin: roomState.pin,
        title: roomState.title,
        subject: roomState.subject,
        grade: roomState.grade,
        questionCount: roomState.totalQuestions,
        participantCount: roomState.participantCount,
        winners: roomState.leaderboard.slice(0, 3).map((row, idx) => ({
          studentId: row.studentId,
          studentName: row.studentName,
          groupId: row.groupId || '',
          score: row.score,
          rank: idx + 1,
        })),
        createdAt: new Date().toISOString(),
      };
      const awarded = await saveLiveQuizSessionAndAwardWinners({ session: summary, students });
      await syncAllGroupLeaderboards({
        groups,
        students,
        achievementsList,
        pointRewards,
      });
      setAwardsSavedPin(roomState.pin);
      onNotify(`تم حفظ نتائج التحدي ومنح نقاط التميز التلقائية لأول ${awarded} طلاب!`, 'success');
      if (onRefresh) await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ النتائج.', 'error');
    } finally {
      setSavingAwards(false);
    }
  };

  const toggleQuestionSelect = (id: string) => {
    setSelectedQuestionIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const leaveRoom = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setRoomState(null);
    setConnected(false);
  };

  const myRow =
    mode === 'student' && student && roomState
      ? roomState.leaderboard.find((r) => r.studentId === student.id)
      : undefined;

  const optionStyles = [
    'bg-blue-600 hover:bg-blue-700 text-white border-blue-700',
    'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700',
    'bg-amber-600 hover:bg-amber-700 text-white border-amber-700',
    'bg-rose-600 hover:bg-rose-700 text-white border-rose-700',
  ];

  // ---------------- STUDENT MODE ----------------
  if (mode === 'student') {
    if (!roomState || !connected) {
      const currentDuelQ = duelQuestions[duelIdx];
      const displayRival = rivalName.trim() || 'المنافس الذكي';

      return (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-[#C89B3C]/40 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
                  <Radio className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-[#0A192F] dark:text-white">
                    تحدي الحصة المباشر (Live Quiz)
                  </h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                    أدخل رمز المسابقة (PIN) الذي يعرضه الأستاذ للدخول في المنافسة الفورية وكسب نقاط التميز!
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="رمز PIN (6 أرقام)"
                  className="w-44 px-4 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-black text-lg tracking-widest text-[#0A192F] dark:text-white tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleStudentJoin}
                  disabled={connecting}
                  className="px-5 py-3 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-sm hover:bg-[#13294B] disabled:opacity-60 flex items-center gap-2 shrink-0 whitespace-nowrap"
                >
                  <Zap className="w-4 h-4" />
                  {connecting ? 'جارٍ الاتصال...' : 'انضمام للتحدي'}
                </button>
              </div>
            </div>
          </div>

          {/* Instant 1v1 Duel Card */}
          <div className="bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            {!duelActive ? (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#C89B3C]/15 text-[#C89B3C] flex items-center justify-center shrink-0">
                    <Swords className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#0A192F] dark:text-white">
                      مبارزة «1 ضد 1» الفورية
                    </h3>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                      اختر 5 أو 10 أسئلة ونافس زميلك أو المنافس الذكي بالسرعة والدقة واربح +10 نقاط تميز!
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={rivalName}
                    onChange={(e) => setRivalName(e.target.value)}
                    placeholder="اسم المنافس (اختياري)"
                    className="w-40 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-[#0A192F] dark:text-white"
                  />
                  <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                    {([5, 10] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setDuelCount(cnt)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black tabular-nums whitespace-nowrap transition-colors ${
                          duelCount === cnt
                            ? 'bg-[#0A192F] text-[#D4AF37]'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cnt} أسئلة
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={startInstantDuel}
                    disabled={duelPool.length === 0}
                    className="px-5 py-2.5 rounded-xl bg-[#C89B3C] text-[#0A192F] font-black text-xs hover:brightness-105 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4" />
                    <span>ابدأ المبارزة</span>
                  </button>
                </div>
              </div>
            ) : duelFinished ? (
              <div className="text-center py-4 space-y-4">
                <Crown className={`w-12 h-12 mx-auto ${duelMyScore >= duelRivalScore ? 'text-[#C89B3C]' : 'text-slate-400'}`} />
                <div>
                  <h4 className="text-xl font-black text-[#0A192F] dark:text-white">
                    {duelMyScore > duelRivalScore
                      ? 'ألف مبروك! فزت بالمبارزة!'
                      : duelMyScore === duelRivalScore
                      ? 'تعادل رائع ومنافسة قوية!'
                      : 'جولة قوية — حاول مرة أخرى للفوز!'}
                  </h4>
                  <p className="text-xs font-bold text-slate-500 mt-1 tabular-nums">
                    إجاباتك الصحيحة: {duelMyCorrect} من {duelQuestions.length}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
                  <div className="p-4 rounded-xl border border-[#C89B3C]/50 bg-amber-50/50 dark:bg-amber-950/20">
                    <div className="text-[11px] font-bold text-slate-500 truncate">{student?.fullName || 'أنت'}</div>
                    <div className="text-2xl font-black text-[#0A192F] dark:text-[#D4AF37] tabular-nums mt-1">{duelMyScore}</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                    <div className="text-[11px] font-bold text-slate-500 truncate">{displayRival}</div>
                    <div className="text-2xl font-black text-slate-700 dark:text-slate-200 tabular-nums mt-1">{duelRivalScore}</div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={startInstantDuel}
                    className="px-5 py-2.5 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>مبارزة جديدة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuelActive(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
                  >
                    إنهاء
                  </button>
                </div>
              </div>
            ) : currentDuelQ ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3 text-xs font-black tabular-nums">
                    <span className="text-[#0A192F] dark:text-[#D4AF37]">أنت: {duelMyScore}</span>
                    <span className="text-slate-400">ضد</span>
                    <span className="text-slate-600 dark:text-slate-300">{displayRival}: {duelRivalScore}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-black tabular-nums">
                    <span className="text-slate-500">سؤال {duelIdx + 1} / {duelQuestions.length}</span>
                    <span className={`${duelTimer <= 5 ? 'text-rose-600' : 'text-amber-600'} inline-flex items-center gap-1`}>
                      <Clock className="w-3.5 h-3.5" /> {duelTimer} ث
                    </span>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-base font-black text-[#0A192F] dark:text-white leading-relaxed">
                    {currentDuelQ.prompt}
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {currentDuelQ.options.map((opt, idx) => {
                    const isPicked = duelPicked === opt;
                    const isRight = duelPicked !== null && opt.trim() === currentDuelQ.correctAnswer.trim();
                    const isWrong = duelPicked !== null && isPicked && !isRight;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={duelPicked !== null}
                        onClick={() => handleDuelAnswer(opt)}
                        className={`p-3.5 rounded-xl border font-bold text-xs text-right transition flex items-center justify-between gap-2 ${
                          duelPicked === null
                            ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] text-[#0A192F] dark:text-white'
                            : isRight
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : isWrong
                            ? 'bg-rose-600 text-white border-rose-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span>{opt}</span>
                        {isRight && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                        {isWrong && <XCircle className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {duelPicked !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      {duelPicked.trim() === currentDuelQ.correctAnswer.trim()
                        ? 'إجابة صحيحة وسريعة!'
                        : `الإجابة الصحيحة: ${currentDuelQ.correctAnswer}`}
                      {currentDuelQ.explanation ? ` · ${currentDuelQ.explanation}` : ''}
                    </div>
                    <button
                      type="button"
                      onClick={handleDuelNext}
                      className="px-5 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-xs whitespace-nowrap"
                    >
                      {duelIdx + 1 >= duelQuestions.length ? 'عرض نتيجة المبارزة' : 'السؤال التالي'}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white dark:bg-slate-900 border-2 border-[#0A192F] dark:border-[#C89B3C]/60 rounded-2xl p-6 shadow-md space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-black text-[#C89B3C]">
              <Radio className="w-4 h-4 animate-pulse" />
              غرفة مباشرة • رمز: <span className="tabular-nums">{roomState.pin}</span>
            </div>
            <h3 className="text-lg font-black text-[#0A192F] dark:text-white mt-0.5">{roomState.title}</h3>
          </div>
          <div className="flex items-center gap-3">
            {myRow && (
              <div className="px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 text-xs font-black text-amber-800 dark:text-amber-300 tabular-nums">
                نقاطك: {myRow.score} | إجابات صحيحة: {myRow.correctCount}
              </div>
            )}
            <button
              type="button"
              onClick={leaveRoom}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300"
            >
              مغادرة
            </button>
          </div>
        </div>

        {roomState.status === 'lobby' && (
          <div className="py-10 text-center space-y-3">
            <Users className="w-12 h-12 mx-auto text-[#C89B3C]" />
            <h4 className="text-xl font-black text-[#0A192F] dark:text-white">
              أنت متصل بنجاح! في انتظار بدء الأستاذ للسؤال الأول...
            </h4>
            <p className="text-xs font-bold text-slate-500">
              المشاركون المتصلون الآن: <span className="tabular-nums font-black">{roomState.participantCount}</span> طالب
            </p>
          </div>
        )}

        {(roomState.status === 'question' || roomState.status === 'reveal') && roomState.question && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-black text-slate-600 dark:text-slate-300">
              <span className="tabular-nums">
                سؤال {roomState.currentIndex + 1} من {roomState.totalQuestions}
              </span>
              {roomState.status === 'question' && (
                <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 text-base tabular-nums">
                  <Clock className="w-4 h-4" />
                  {timeLeft} ثانية
                </span>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
              <p className="text-lg font-black text-[#0A192F] dark:text-white leading-relaxed">
                {roomState.question.prompt}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {roomState.question.options.map((opt, idx) => {
                const isChosen = selectedAnswer === opt;
                const isCorrect =
                  roomState.status === 'reveal' && roomState.question?.correctAnswer === opt;
                const isWrongChosen =
                  roomState.status === 'reveal' && isChosen && !isCorrect;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={roomState.status !== 'question' || Boolean(myRow?.answeredCurrent)}
                    onClick={() => {
                      setSelectedAnswer(opt);
                      sendWsAction({ type: 'student_submit_answer', answer: opt });
                    }}
                    className={`p-4 rounded-2xl border-2 font-black text-sm text-right transition flex items-center justify-between gap-2 ${
                      roomState.status === 'reveal'
                        ? isCorrect
                          ? 'bg-emerald-600 text-white border-emerald-700 ring-4 ring-emerald-200 dark:ring-emerald-900/50'
                          : isWrongChosen
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 opacity-70'
                        : isChosen
                        ? 'bg-[#0A192F] text-[#D4AF37] border-[#C89B3C] ring-4 ring-[#C89B3C]/30'
                        : `${optionStyles[idx % optionStyles.length]} disabled:opacity-60`
                    }`}
                  >
                    <span>{opt}</span>
                    {isCorrect && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                    {isWrongChosen && <XCircle className="w-5 h-5 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {roomState.status === 'question' && myRow?.answeredCurrent && (
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200 text-xs font-black text-center">
                تم تثبيت إجابتك بنجاح! في انتظار كشف النتيجة...
              </div>
            )}

            {roomState.status === 'reveal' && (
              <div
                className={`p-4 rounded-2xl border text-center space-y-1 ${
                  myRow?.lastCorrect
                    ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-300 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-900/20 border-rose-300 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="font-black text-sm">
                  {myRow?.lastCorrect
                    ? `أحسنت! إجابة صحيحة (+${myRow.lastPointsEarned} نقطة سرعة)`
                    : `الإجابة الصحيحة هي: ${roomState.question.correctAnswer}`}
                </div>
                {roomState.question.explanation && (
                  <p className="text-xs font-bold opacity-85">{roomState.question.explanation}</p>
                )}
              </div>
            )}
          </div>
        )}

        {roomState.status === 'ended' && (
          <div className="space-y-4 py-4 text-center">
            <Crown className="w-12 h-12 mx-auto text-[#C89B3C]" />
            <h4 className="text-xl font-black text-[#0A192F] dark:text-white">انتهى التحدي! منصة التتويج</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {roomState.leaderboard.slice(0, 3).map((row, idx) => (
                <div
                  key={row.studentId}
                  className="p-4 rounded-2xl border-2 border-[#C89B3C]/40 bg-amber-50/60 dark:bg-amber-900/20"
                >
                  <div className="text-xs font-black text-[#C89B3C]">المركز #{idx + 1}</div>
                  <div className="font-black text-base text-[#0A192F] dark:text-white mt-1">{row.studentName}</div>
                  <div className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                    {row.score} نقطة
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------- TEACHER MODE ----------------
  return (
    <div className="space-y-6">
      {!roomState || !connected ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#0A192F] dark:text-white">
                  تجهيز مسابقة الحصة المباشرة (Live Quiz)
                </h3>
                <p className="text-xs font-bold text-slate-500">
                  افتح ساحة تفاعلية بالـ PIN وأشعل الحماس بنقاط السرعة والدقة
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">عنوان التحدي</label>
                <input
                  type="text"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-[#0A192F] dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">المادة</label>
                  <select
                    value={filterSubject}
                    onChange={(e) => setFilterSubject(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">كل المواد</option>
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">الصف</label>
                  <select
                    value={filterGrade}
                    onChange={(e) => setFilterGrade(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">كل الصفوف</option>
                    {gradeOptions.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">نمط المنافسة</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'solo' as const, label: 'فردي حر' },
                    { id: 'teams' as const, label: 'تحدي فريقين' },
                    { id: 'duel_1v1' as const, label: 'مبارزة 1×1' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMatchMode(m.id)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-black whitespace-nowrap transition-colors ${
                        matchMode === m.id
                          ? 'bg-[#0A192F] text-[#D4AF37] border-[#C89B3C]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {matchMode === 'duel_1v1' && (
                <div>
                  <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">عدد أسئلة المبارزة</label>
                  <div className="grid grid-cols-2 gap-2">
                    {([5, 10] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setQuickCount(cnt)}
                        className={`py-2 rounded-xl border text-xs font-black tabular-nums ${
                          quickCount === cnt
                            ? 'bg-[#C89B3C]/20 border-[#C89B3C] text-[#0A192F] dark:text-[#FDE68A]'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cnt} أسئلة سريعة
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">
                  زمن السؤال الواحد: <span className="tabular-nums text-[#C89B3C]">{durationSec} ثانية</span>
                </label>
                <input
                  type="range"
                  min={15}
                  max={60}
                  step={5}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full accent-[#0A192F]"
                />
              </div>

              <button
                type="button"
                onClick={handleTeacherCreateRoom}
                disabled={connecting || objectiveBank.length === 0}
                className="w-full py-3 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-sm hover:bg-[#13294B] disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" />
                {connecting
                  ? 'جارٍ فتح الغرفة...'
                  : `فتح الغرفة المباشرة (${selectedQuestionIds.length || Math.min(matchMode === 'duel_1v1' ? quickCount : 8, objectiveBank.length)} أسئلة)`}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#0A192F] dark:text-white">
                اختر الأسئلة الموضوعية من بنك الأسئلة ({objectiveBank.length} سؤال جاهز)
              </h4>
              <button
                type="button"
                onClick={() =>
                  setSelectedQuestionIds(
                    selectedQuestionIds.length === Math.min(12, objectiveBank.length)
                      ? []
                      : objectiveBank.slice(0, 12).map((q) => q.id)
                  )
                }
                className="text-xs font-black text-[#C89B3C] hover:underline"
              >
                {selectedQuestionIds.length > 0 ? 'مسح الاختيار' : 'اختيار أول 12 سؤال'}
              </button>
            </div>

            {objectiveBank.length === 0 ? (
              <div className="p-8 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                لا توجد أسئلة موضوعية (اختيار من متعدد / صح وخطأ) مطابقة للفلتر في بنك الأسئلة.
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {objectiveBank.slice(0, 40).map((q) => {
                  const picked = selectedQuestionIds.includes(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => toggleQuestionSelect(q.id)}
                      className={`w-full text-right p-3 rounded-xl border transition flex items-start gap-2.5 ${
                        picked
                          ? 'bg-[#0A192F]/5 dark:bg-[#C89B3C]/10 border-[#C89B3C]'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 text-xs font-black ${
                          picked ? 'bg-[#0A192F] text-[#D4AF37]' : 'bg-white dark:bg-slate-700 border border-slate-300'
                        }`}
                      >
                        {picked ? '✓' : <Plus className="w-3 h-3" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-black text-[#0A192F] dark:text-white truncate">{q.prompt}</div>
                        <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                          {q.subject} • {q.grade} • {q.options?.length || 0} خيارات
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border-2 border-[#0A192F] dark:border-[#C89B3C]/60 rounded-2xl p-6 space-y-6">
          {/* Active Room Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-4">
              <div className="px-5 py-3 rounded-2xl bg-[#0A192F] text-[#D4AF37] text-center">
                <div className="text-[10px] font-bold opacity-80">رمز الانضمام (PIN)</div>
                <div className="text-3xl font-black tracking-widest tabular-nums">{roomState.pin}</div>
              </div>
              <div>
                <h3 className="text-lg font-black text-[#0A192F] dark:text-white">{roomState.title}</h3>
                <div className="text-xs font-bold text-slate-500 flex items-center gap-3 mt-1">
                  <span>{roomState.subject} • {roomState.grade}</span>
                  <span className="tabular-nums font-black text-emerald-600">
                    المشاركون: {roomState.participantCount} طالب
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {roomState.status === 'lobby' && (
                <button
                  type="button"
                  onClick={() => sendWsAction({ type: 'teacher_next_question' })}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-black text-sm hover:bg-emerald-700 flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  بدء السؤال الأول
                </button>
              )}
              {roomState.status === 'question' && (
                <button
                  type="button"
                  onClick={() => sendWsAction({ type: 'teacher_reveal_answer' })}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 text-white font-black text-sm hover:bg-amber-700"
                >
                  كشف الإجابة والترتيب ({roomState.answeredCount}/{roomState.participantCount})
                </button>
              )}
              {roomState.status === 'reveal' && (
                <button
                  type="button"
                  onClick={() => sendWsAction({ type: 'teacher_next_question' })}
                  className="px-5 py-2.5 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-sm hover:bg-[#13294B]"
                >
                  {roomState.currentIndex + 1 >= roomState.totalQuestions
                    ? 'إعلان منصة التتويج النهائية'
                    : `السؤال التالي (${roomState.currentIndex + 2}/${roomState.totalQuestions})`}
                </button>
              )}
              {roomState.status !== 'ended' && (
                <button
                  type="button"
                  onClick={() => sendWsAction({ type: 'teacher_end_session' })}
                  className="px-4 py-2.5 rounded-xl border border-rose-200 text-rose-700 font-black text-xs hover:bg-rose-50 flex items-center gap-1"
                >
                  <Square className="w-3.5 h-3.5" />
                  إنهاء
                </button>
              )}
              <button
                type="button"
                onClick={leaveRoom}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300"
              >
                إغلاق الشاشة
              </button>
            </div>
          </div>

          {/* Question & Live Leaderboard */}
          {roomState.question && (roomState.status === 'question' || roomState.status === 'reveal') && (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between text-xs font-black text-slate-500">
                <span className="tabular-nums">
                  السؤال {roomState.currentIndex + 1} من {roomState.totalQuestions}
                </span>
                {roomState.status === 'question' ? (
                  <span className="text-rose-600 text-base tabular-nums flex items-center gap-1">
                    <Clock className="w-4 h-4" /> {timeLeft} ث
                  </span>
                ) : (
                  <span className="text-emerald-600 font-black">
                    الإجابة الصحيحة: {roomState.question.correctAnswer}
                  </span>
                )}
              </div>
              <div className="text-lg font-black text-[#0A192F] dark:text-white">{roomState.question.prompt}</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                {roomState.question.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border text-xs font-black ${
                      roomState.status === 'reveal' && roomState.question?.correctAnswer === opt
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-[#0A192F] dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#C89B3C]" />
                لوحة الصدارة المباشرة ({roomState.leaderboard.length})
              </h4>
              {roomState.status === 'ended' && roomState.leaderboard.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveResultsAndAward}
                  disabled={savingAwards || awardsSavedPin === roomState.pin}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-black text-xs hover:bg-emerald-700 disabled:opacity-60 flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  {awardsSavedPin === roomState.pin
                    ? 'تم حفظ النتائج ومنح نقاط التميز ✓'
                    : savingAwards
                    ? 'جارٍ منح النقاط...'
                    : 'اعتماد النتائج ومنح (+30 / +20 / +10) نقاط تميز للأوائل'}
                </button>
              )}
            </div>

            {/* Team Battle Live Scoreboard */}
            {matchMode === 'teams' && roomState.leaderboard.length > 0 && (() => {
              const teamA = roomState.leaderboard.filter((_, i) => i % 2 === 0);
              const teamB = roomState.leaderboard.filter((_, i) => i % 2 === 1);
              const scoreA = teamA.reduce((s, r) => s + r.score, 0);
              const scoreB = teamB.reduce((s, r) => s + r.score, 0);
              const total = Math.max(1, scoreA + scoreB);
              return (
                <div className="p-4 rounded-2xl border border-[#C89B3C]/50 bg-slate-50 dark:bg-slate-800/60 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                      فريق الصقور ({teamA.length}): {scoreA} نقطة
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                      فريق النجوم ({teamB.length}): {scoreB} نقطة
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-emerald-600/30 overflow-hidden flex">
                    <div
                      className="h-full bg-[#0A192F] dark:bg-[#D4AF37] transition-all duration-300"
                      style={{ width: `${Math.round((scoreA / total) * 100)}%` }}
                    />
                    <div className="h-full bg-emerald-600 flex-1" />
                  </div>
                </div>
              );
            })()}

            {/* 1v1 Head-to-Head Versus Banner */}
            {matchMode === 'duel_1v1' && roomState.leaderboard.length >= 2 && (
              <div className="p-4 rounded-2xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/20 flex items-center justify-between gap-4">
                <div className="flex-1 text-center">
                  <div className="text-xs font-black text-[#0A192F] dark:text-white truncate">
                    {roomState.leaderboard[0].studentName}
                  </div>
                  <div className="text-2xl font-black text-[#C89B3C] tabular-nums">
                    {roomState.leaderboard[0].score}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
                  <Swords className="w-5 h-5" />
                </div>
                <div className="flex-1 text-center">
                  <div className="text-xs font-black text-[#0A192F] dark:text-white truncate">
                    {roomState.leaderboard[1].studentName}
                  </div>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {roomState.leaderboard[1].score}
                  </div>
                </div>
              </div>
            )}

            {roomState.leaderboard.length === 0 ? (
              <div className="p-6 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                في انتظار دخول الطلاب بالرمز <span className="tabular-nums font-black">{roomState.pin}</span> من بوابة الطالب...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {roomState.leaderboard.map((row, idx) => (
                  <div
                    key={row.studentId}
                    className={`p-3.5 rounded-xl border flex items-center justify-between ${
                      idx === 0
                        ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#0A192F] text-[#D4AF37] text-xs font-black flex items-center justify-center shrink-0 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-black text-xs text-[#0A192F] dark:text-white truncate">{row.studentName}</div>
                        <div className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {row.correctCount} إجابة صحيحة {row.answeredCurrent && roomState.status === 'question' ? '• أجاب' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                      {row.score}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Past Saved Sessions */}
      {liveQuizSessions.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-black text-[#0A192F] dark:text-white">سجل مسابقات الحصة السابقة</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {liveQuizSessions.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-[#0A192F] dark:text-white">{s.title}</span>
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                    {s.participantCount} مشارك • {s.createdAt.slice(0, 10)}
                  </span>
                </div>
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  الأوائل: {s.winners.map((w) => `#${w.rank} ${w.studentName} (${w.score})`).join(' | ') || '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
