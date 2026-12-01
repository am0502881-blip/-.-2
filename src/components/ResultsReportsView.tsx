import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Camera,
  CheckCircle2,
  FileDown,
  MessageCircle,
  Printer,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db, getAuthHeader } from '../lib/firebase';
import type {
  AiEssaySuggestion,
  AttendanceRecord,
  Exam,
  ExamAnswerKey,
  ExamAttempt,
  Group,
  HomeworkSubmission,
  LibraryItem,
  Payment,
  PlatformSettings,
  PointReward,
  QuestionBankItem,
  RemedialAssignment,
  Student,
  StudentAchievementState,
} from '../types';
import {
  grantExcellencePoints,
  makeId,
  reviewHomeworkSubmission,
  saveRemedialAssignment,
  saveSettings,
  syncAllGroupLeaderboards,
  updateExamAttemptGrade,
} from '../services/platformService';
import {
  buildExamResultWhatsAppMessage,
  buildUnifiedParentReportMessage,
  buildWhatsAppUrl,
  getTeacherSenderWhatsAppPhone,
  isRealWhatsAppPhone,
} from '../lib/whatsapp';

interface ResultsReportsViewProps {
  students: Student[];
  groups: Group[];
  exams: Exam[];
  attempts: ExamAttempt[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  settings: PlatformSettings;
  questionBank: QuestionBankItem[];
  remedialAssignments: RemedialAssignment[];
  libraryItems: LibraryItem[];
  homeworkSubmissions?: HomeworkSubmission[];
  pointRewards?: PointReward[];
  subAction?: string;
  subActionNonce?: number;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ResultsReportsView: React.FC<ResultsReportsViewProps> = ({
  students,
  groups,
  exams,
  attempts,
  attendance,
  payments,
  settings,
  questionBank,
  remedialAssignments,
  libraryItems,
  homeworkSubmissions = [],
  pointRewards = [],
  subAction,
  subActionNonce,
  onRefresh,
  notify,
}) => {
  const [subTab, setSubTab] = useState<'analytics' | 'homework'>('analytics');
  const gradingQueueRef = useRef<HTMLDivElement | null>(null);
  const remedialSectionRef = useRef<HTMLDivElement | null>(null);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [essayScores, setEssayScores] = useState<Record<string, number>>({});
  const [teacherNotes, setTeacherNotes] = useState<Record<string, string>>({});
  const [aiSuggestions, setAiSuggestions] = useState<Record<string, Record<string, AiEssaySuggestion>>>({});
  const [aiGradingId, setAiGradingId] = useState<string | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, string>>({});

  // Homework review inputs
  const [hwScores, setHwScores] = useState<Record<string, number>>({});
  const [hwMaxScores, setHwMaxScores] = useState<Record<string, number>>({});
  const [hwNotes, setHwNotes] = useState<Record<string, string>>({});
  const [hwAiLoadingId, setHwAiLoadingId] = useState<string | null>(null);

  // Camera/Image Paper Grader Modal
  const [paperGraderOpen, setPaperGraderOpen] = useState(false);
  const [paperExamId, setPaperExamId] = useState('');
  const [paperTitle, setPaperTitle] = useState('');
  const [paperMaxScore, setPaperMaxScore] = useState(20);
  const [paperImageDataUrl, setPaperImageDataUrl] = useState('');
  const [paperGrading, setPaperGrading] = useState(false);
  const [paperResult, setPaperResult] = useState<{
    detectedText: string;
    suggestedScore: number;
    feedback: string;
    itemNotes: string[];
  } | null>(null);

  // Closed-Loop Remedial Generator State
  const [remedialModalOpen, setRemedialModalOpen] = useState(false);
  const [remedialTitle, setRemedialTitle] = useState('');
  const [remedialCount, setRemedialCount] = useState(6);
  const [remedialStudentIds, setRemedialStudentIds] = useState<string[]>([]);
  const [generatingRemedial, setGeneratingRemedial] = useState(false);

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'homework') {
      setSubTab('homework');
    } else if (subAction === 'analytics' || subAction === 'reports') {
      setSubTab('analytics');
    } else if (subAction === 'camera_grader') {
      setSubTab('analytics');
      setPaperResult(null);
      setPaperGraderOpen(true);
    } else if (subAction === 'grading' || subAction === 'attempts') {
      setSubTab('analytics');
      window.setTimeout(() => {
        gradingQueueRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else if (subAction === 'remedial') {
      setSubTab('analytics');
      window.setTimeout(() => {
        remedialSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }, [subAction, subActionNonce]);

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) || null,
    [exams, selectedExamId]
  );

  const filteredAttempts = useMemo(() => {
    return attempts
      .filter((a) => !selectedExamId || a.examId === selectedExamId)
      .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt));
  }, [attempts, selectedExamId]);

  const completedAttempts = useMemo(
    () => filteredAttempts.filter((a) => a.status !== 'in_progress'),
    [filteredAttempts]
  );

  const [awardingFullScores, setAwardingFullScores] = useState(false);

  const rewardedSourceIds = useMemo(
    () => new Set(pointRewards.map((r) => r.sourceId).filter((s): s is string => Boolean(s))),
    [pointRewards]
  );

  const eligibleFullScoreAttempts = useMemo(
    () =>
      completedAttempts.filter((a) => {
        const total = a.totalScore ?? a.objectiveScore ?? 0;
        return (a.maxScore || 0) > 0 && total >= (a.maxScore || 0) && !rewardedSourceIds.has(`exam_full_${a.id}`);
      }),
    [completedAttempts, rewardedSourceIds]
  );

  // Previous-exam comparison map per attempt
  const attemptDeltaMap = useMemo(() => {
    const map = new Map<string, number | null>();
    const byStudent = new Map<string, ExamAttempt[]>();
    for (const att of attempts) {
      if (att.status === 'in_progress') continue;
      const list = byStudent.get(att.studentId) || [];
      list.push(att);
      byStudent.set(att.studentId, list);
    }
    for (const [, list] of byStudent) {
      const sorted = [...list].sort((a, b) =>
        (a.submittedAt || a.startedAt).localeCompare(b.submittedAt || b.startedAt)
      );
      sorted.forEach((a, idx) => {
        if (idx === 0) {
          map.set(a.id, null);
        } else {
          const curPct = Math.round(((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100);
          const prev = sorted[idx - 1];
          const prevPct = Math.round(((prev.totalScore ?? prev.objectiveScore ?? 0) / (prev.maxScore || 1)) * 100);
          map.set(a.id, curPct - prevPct);
        }
      });
    }
    return map;
  }, [attempts]);

  // Distribution & KPIs
  const examAnalytics = useMemo(() => {
    const valid = completedAttempts.filter((a) => (a.maxScore || 0) > 0);
    const pcts = valid.map((a) =>
      Math.round(((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100)
    );
    const avgPct = pcts.length > 0 ? Math.round(pcts.reduce((acc, v) => acc + v, 0) / pcts.length) : 0;
    const passCount = pcts.filter((p) => p >= 50).length;
    const passRate = pcts.length > 0 ? Math.round((passCount / pcts.length) * 100) : 0;

    const distribution = [
      { label: 'أقل من 50% (يحتاج علاجاً)', count: pcts.filter((p) => p < 50).length, color: 'bg-red-500' },
      { label: '50% - 74% (مقبول / جيد)', count: pcts.filter((p) => p >= 50 && p < 75).length, color: 'bg-amber-500' },
      { label: '75% - 89% (جيد جداً)', count: pcts.filter((p) => p >= 75 && p < 90).length, color: 'bg-blue-600' },
      { label: '90% - 100% (امتياز)', count: pcts.filter((p) => p >= 90).length, color: 'bg-emerald-600' },
    ];

    // Question-level & Skill/Lesson analytics from questionBreakdown
    const qMap = new Map<string, { prompt: string; lesson: string; skill: string; total: number; correct: number }>();
    const skillMap = new Map<string, { total: number; correct: number }>();
    const lessonMap = new Map<string, { total: number; correct: number }>();

    for (const att of valid) {
      for (const qb of att.questionBreakdown || []) {
        if (qb.isCorrect === null) continue;
        const qKey = qb.questionId || qb.prompt || 'q';
        const qCur = qMap.get(qKey) || {
          prompt: qb.prompt || 'سؤال',
          lesson: qb.lesson || '',
          skill: qb.skill || '',
          total: 0,
          correct: 0,
        };
        qCur.total += 1;
        if (qb.isCorrect) qCur.correct += 1;
        qMap.set(qKey, qCur);

        if (qb.skill) {
          const sCur = skillMap.get(qb.skill) || { total: 0, correct: 0 };
          sCur.total += 1;
          if (qb.isCorrect) sCur.correct += 1;
          skillMap.set(qb.skill, sCur);
        }

        if (qb.lesson) {
          const lCur = lessonMap.get(qb.lesson) || { total: 0, correct: 0 };
          lCur.total += 1;
          if (qb.isCorrect) lCur.correct += 1;
          lessonMap.set(qb.lesson, lCur);
        }
      }
    }

    const questionStats = Array.from(qMap.values())
      .map((item) => ({ ...item, pct: Math.round((item.correct / Math.max(1, item.total)) * 100) }))
      .sort((a, b) => a.pct - b.pct);

    const skillStats = Array.from(skillMap.entries())
      .map(([name, v]) => ({ name, ...v, pct: Math.round((v.correct / Math.max(1, v.total)) * 100) }))
      .sort((a, b) => a.pct - b.pct);

    const lessonStats = Array.from(lessonMap.entries())
      .map(([name, v]) => ({ name, ...v, pct: Math.round((v.correct / Math.max(1, v.total)) * 100) }))
      .sort((a, b) => a.pct - b.pct);

    const pendingEssayCount = valid.filter((a) => a.status === 'submitted').length;

    return {
      totalSubmissions: valid.length,
      avgPct,
      passRate,
      pendingEssayCount,
      distribution,
      hardestQuestions: questionStats.slice(0, 5),
      easiestQuestions: [...questionStats].reverse().slice(0, 3),
      skillStats,
      lessonStats,
    };
  }, [completedAttempts]);

  const rankedStudents = useMemo(() => {
    return students
      .filter((s) => !s.isArchived)
      .map((s) => {
        const stuAttempts = attempts.filter((a) => a.studentId === s.id && a.status !== 'in_progress');
        const totalObtained = stuAttempts.reduce(
          (acc, a) => acc + (a.totalScore ?? a.objectiveScore ?? 0),
          0
        );
        const totalPossible = stuAttempts.reduce((acc, a) => acc + (a.maxScore || 0), 0);
        const pct = totalPossible > 0 ? Math.round((totalObtained / totalPossible) * 100) : 0;
        const stuAtt = attendance.filter((a) => a.studentId === s.id);
        const presentRate =
          stuAtt.length > 0
            ? Math.round((stuAtt.filter((a) => a.status === 'present').length / stuAtt.length) * 100)
            : 100;
        return { student: s, examCount: stuAttempts.length, pct, presentRate };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [students, attempts, attendance]);

  const groupStats = useMemo(() => {
    return groups.map((g) => {
      const gStudents = students.filter((s) => !s.isArchived && s.groupIds.includes(g.id));
      const gIds = new Set(gStudents.map((s) => s.id));
      const gAttempts = completedAttempts.filter((a) => gIds.has(a.studentId) && a.maxScore);
      const avgPct =
        gAttempts.length > 0
          ? Math.round(
              gAttempts.reduce(
                (acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100,
                0
              ) / gAttempts.length
            )
          : 0;
      const passRate =
        gAttempts.length > 0
          ? Math.round(
              (gAttempts.filter(
                (a) => (a.totalScore ?? a.objectiveScore ?? 0) >= (a.maxScore || 0) * 0.5
              ).length /
                gAttempts.length) *
                100
            )
          : 0;
      return { group: g, studentCount: gStudents.length, avgPct, passRate };
    });
  }, [groups, students, completedAttempts]);

  const handleVerifyReceipt = async (attempt: ExamAttempt) => {
    if (!attempt.gradingReceipt) return;
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/exams/verify-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ gradingReceipt: attempt.gradingReceipt }),
      });
      const data = (await resp.json()) as { valid: boolean };
      setVerifiedMap((prev) => ({
        ...prev,
        [attempt.id]: data.valid ? 'موثق من الخادم ✓' : 'تحذير: تلاعب!',
      }));
    } catch {
      notify('error', 'تعذر التحقق من التوقيع.');
    }
  };

  const handleAiEssayAssist = async (attempt: ExamAttempt) => {
    setAiGradingId(attempt.id);
    try {
      const ex = exams.find((e) => e.id === attempt.examId);
      const keySnap = await getDoc(doc(db, 'examAnswerKeys', attempt.examId));
      const answerKey = keySnap.exists() ? (keySnap.data() as ExamAnswerKey).answers : [];
      const essayQuestions = (ex?.questions || [])
        .filter((q) => !['اختر الإجابة الصحيحة', 'صح وخطأ', 'أكمل'].includes(q.type))
        .map((q) => {
          const match = answerKey.find((k) => k.id === q.id);
          return {
            id: q.id,
            type: q.type,
            prompt: q.prompt,
            correctAnswer: match?.correctAnswer || '',
            points: q.points,
          };
        });

      if (essayQuestions.length === 0) {
        notify('info', 'لا توجد أسئلة مقالية في هذا الامتحان.');
        return;
      }

      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/grade-essay-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          examId: attempt.examId,
          studentAnswers: attempt.answers || {},
          questions: essayQuestions,
        }),
      });
      const data = (await resp.json()) as {
        feedbackMap?: Record<string, AiEssaySuggestion>;
        totalSuggestedEssay?: number;
        error?: string;
      };
      if (!resp.ok) {
        notify('error', data.error || 'تعذر التقييم الآلي للمقالي.');
        return;
      }

      if (data.feedbackMap) {
        setAiSuggestions((prev) => ({ ...prev, [attempt.id]: data.feedbackMap! }));
        const combinedFeedback = Object.values(data.feedbackMap)
          .map((item) => item.feedback)
          .filter(Boolean)
          .join(' · ');
        setTeacherNotes((prev) => ({
          ...prev,
          [attempt.id]: prev[attempt.id] || combinedFeedback,
        }));
      }
      if (typeof data.totalSuggestedEssay === 'number') {
        setEssayScores((prev) => ({ ...prev, [attempt.id]: data.totalSuggestedEssay! }));
      }
      notify('success', 'تم اقتراح درجة المقالي وملاحظات التصحيح — راجعها ثم اضغط اعتماد.');
    } catch {
      notify('error', 'فشل الاتصال بالخادم لتقييم الأسئلة المقالية.');
    } finally {
      setAiGradingId(null);
    }
  };

  const syncLeaderboardAfterRewards = async () => {
    const [achSnap, rewSnap] = await Promise.all([
      getDocs(collection(db, 'studentAchievements')),
      getDocs(collection(db, 'pointRewards')),
    ]);
    await syncAllGroupLeaderboards({
      groups,
      students,
      achievementsList: achSnap.docs.map((d) => d.data() as StudentAchievementState),
      pointRewards: rewSnap.docs.map((d) => d.data() as PointReward),
    });
  };

  const handleSaveEssayGrade = async (attempt: ExamAttempt) => {
    const score = Number(essayScores[attempt.id] ?? attempt.essayScore ?? 0);
    const feedback = teacherNotes[attempt.id] ?? attempt.teacherFeedback ?? '';
    const aiFeed = aiSuggestions[attempt.id] ?? attempt.aiEssayFeedback;
    await updateExamAttemptGrade(attempt, score, feedback, aiFeed);
    const nextTotal = (Number(attempt.objectiveScore) || 0) + score;
    if (attempt.maxScore && attempt.maxScore > 0 && nextTotal >= attempt.maxScore) {
      await syncLeaderboardAfterRewards();
    }
    notify('success', `تم اعتماد الدرجة النهائية للطالب ${attempt.studentName}.`);
    await onRefresh();
  };

  const handleAwardFullScoreAttempt = async (attempt: ExamAttempt) => {
    setAwardingFullScores(true);
    try {
      const stu = students.find((s) => s.id === attempt.studentId);
      const primaryGroup = groups.find((g) => stu?.groupIds.includes(g.id));
      const res = await grantExcellencePoints({
        studentId: attempt.studentId,
        studentName: attempt.studentName || stu?.fullName || 'طالب',
        groupId: primaryGroup?.id,
        groupName: primaryGroup?.name,
        points: 25,
        reason: 'full_exam_score',
        reasonLabel: `الدرجة الكاملة في امتحان "${attempt.examTitle || 'امتحان إلكتروني'}"`,
        sourceId: `exam_full_${attempt.id}`,
      });
      if (res.duplicate) {
        notify('info', 'تمت مكافأة هذه المحاولة مسبقاً.');
      } else {
        await syncLeaderboardAfterRewards();
        notify('success', `تم منح +25 نقطة تميز للطالب ${attempt.studentName} لتحقيق الدرجة الكاملة!`);
        await onRefresh();
      }
    } catch {
      notify('error', 'تعذر منح مكافأة الدرجة الكاملة.');
    } finally {
      setAwardingFullScores(false);
    }
  };

  const handleBatchAwardFullScores = async () => {
    if (eligibleFullScoreAttempts.length === 0) {
      notify('info', 'تمت مكافأة جميع أصحاب الدرجات الكاملة بالفعل.');
      return;
    }
    setAwardingFullScores(true);
    try {
      let count = 0;
      for (const att of eligibleFullScoreAttempts) {
        const stu = students.find((s) => s.id === att.studentId);
        const primaryGroup = groups.find((g) => stu?.groupIds.includes(g.id));
        const res = await grantExcellencePoints({
          studentId: att.studentId,
          studentName: att.studentName || stu?.fullName || 'طالب',
          groupId: primaryGroup?.id,
          groupName: primaryGroup?.name,
          points: 25,
          reason: 'full_exam_score',
          reasonLabel: `الدرجة الكاملة في امتحان "${att.examTitle || 'امتحان إلكتروني'}"`,
          sourceId: `exam_full_${att.id}`,
        });
        if (!res.duplicate) count++;
      }
      if (count > 0) {
        await syncLeaderboardAfterRewards();
        notify('success', `تم منح +25 نقطة تميز لـ ${count} طالب حققوا الدرجة الكاملة!`);
        await onRefresh();
      }
    } catch {
      notify('error', 'حدث خطأ أثناء مكافأة أصحاب الدرجات الكاملة.');
    } finally {
      setAwardingFullScores(false);
    }
  };

  const openRemedialModal = () => {
    const weakIds = completedAttempts
      .filter((a) => ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100 < 75)
      .map((a) => a.studentId);
    setRemedialStudentIds(Array.from(new Set(weakIds)));
    setRemedialTitle(
      selectedExam
        ? `تدريب علاجي: ${selectedExam.title}`
        : 'تدريب علاجي شامل على نقاط الضعف'
    );
    setRemedialModalOpen(true);
  };

  const handleGenerateAndSendRemedial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remedialStudentIds.length === 0) {
      notify('error', 'يرجى تحديد طالب واحد على الأقل لإرسال التدريب العلاجي.');
      return;
    }

    setGeneratingRemedial(true);
    try {
      const weakLessons = examAnalytics.lessonStats.filter((l) => l.pct < 70).map((l) => l.name);
      const weakSkills = examAnalytics.skillStats.filter((s) => s.pct < 70).map((s) => s.name);
      const missedPrompts = examAnalytics.hardestQuestions.map((q) => q.prompt);

      const subject = selectedExam?.subject || 'اللغة العربية';
      const grade = selectedExam?.grade || 'الصف الأول الإعدادي';

      const relatedLibText = libraryItems
        .filter((l) => l.subject === subject && (l.grade === grade || weakLessons.some((wl) => l.title.includes(wl) || l.lesson?.includes(wl))))
        .slice(0, 3)
        .map((l) => l.extractedText.slice(0, 2500))
        .join('\n\n');

      let generatedQuestions: Array<{
        id: string;
        type: string;
        prompt: string;
        options: string[];
        correctAnswer: string;
        explanation?: string;
        points: number;
        difficulty: 'easy' | 'medium' | 'hard';
        skill?: string;
        unit?: string;
        lesson?: string;
      }> = [];

      // Try AI generation first, fall back to matching Question Bank items
      try {
        const headers = await getAuthHeader();
        const resp = await fetch('/api/ai/generate-remedial', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            subject,
            grade,
            weakLessons,
            weakSkills,
            missedPrompts,
            sourceText: relatedLibText,
            count: remedialCount,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { questions?: typeof generatedQuestions };
          if (data.questions && data.questions.length > 0) {
            generatedQuestions = data.questions.map((q) => ({
              ...q,
              options: q.options || [],
              difficulty: q.difficulty || 'medium',
            }));
          }
        }
      } catch {
        // fallback below
      }

      if (generatedQuestions.length === 0) {
        const bankMatches = questionBank
          .filter((q) => q.subject === subject && (q.grade === grade || weakLessons.includes(q.lesson || '')))
          .slice(0, remedialCount)
          .map((q) => ({
            id: q.id,
            type: q.type,
            prompt: q.prompt,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            explanation: q.explanation || '',
            points: q.points || 1,
            difficulty: q.difficulty || 'medium',
            skill: q.skill || 'الفهم والاستيعاب',
            unit: q.unit || '',
            lesson: q.lesson || '',
          }));
        generatedQuestions = bankMatches;
      }

      if (generatedQuestions.length === 0) {
        notify('error', 'تعذر توليد أسئلة علاجية حالياً. تأكد من وجود أسئلة في البنك أو تفعيل الذكاء الاصطناعي.');
        return;
      }

      const now = new Date().toISOString();
      for (const sid of remedialStudentIds) {
        const stu = students.find((s) => s.id === sid);
        const stuAtt = completedAttempts.find((a) => a.studentId === sid);
        const preScorePct = stuAtt && stuAtt.maxScore
          ? Math.round(((stuAtt.totalScore ?? stuAtt.objectiveScore ?? 0) / stuAtt.maxScore) * 100)
          : 50;

        await saveRemedialAssignment({
          id: makeId('rem'),
          studentId: sid,
          studentName: stu?.fullName || sid,
          sourceExamId: selectedExam?.id || '',
          sourceExamTitle: selectedExam?.title || 'تقييم عام',
          title: remedialTitle.trim() || 'تدريب علاجي مستهدف',
          subject,
          grade,
          weakLessons: weakLessons.length > 0 ? weakLessons : [selectedExam?.lesson || 'مراجعة المنهج'],
          weakSkills: weakSkills.length > 0 ? weakSkills : ['الفهم والاستيعاب'],
          preScorePct,
          questions: generatedQuestions,
          status: 'assigned',
          createdAt: now,
        });
      }

      notify('success', `تم إرسال التدريب العلاجي (${generatedQuestions.length} أسئلة) إلى ${remedialStudentIds.length} طالب بنجاح.`);
      setRemedialModalOpen(false);
      await onRefresh();
    } catch {
      notify('error', 'حدث خطأ أثناء إرسال التدريب العلاجي.');
    } finally {
      setGeneratingRemedial(false);
    }
  };

  const exportResultsCsv = () => {
    const lines = ['الطالب,الامتحان,الموضوعي,المقالي,الإجمالي,العظمى,النسبة,الحالة'];
    for (const a of filteredAttempts) {
      const total = a.totalScore ?? a.objectiveScore ?? 0;
      const pct = a.maxScore ? Math.round((total / a.maxScore) * 100) : 0;
      lines.push(
        `"${a.studentName}","${a.examTitle}",${a.objectiveScore || 0},${a.essayScore || 0},${total},${a.maxScore || 0},${pct}%,${a.status}`
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'exam-results-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportResultsWord = () => {
    const rowsHtml = filteredAttempts
      .map((a) => {
        const total = a.totalScore ?? a.objectiveScore ?? 0;
        const pct = a.maxScore ? Math.round((total / a.maxScore) * 100) : 0;
        return `<tr>
          <td>${a.studentName || ''}</td>
          <td>${a.examTitle || ''}</td>
          <td>${a.objectiveScore || 0}</td>
          <td>${a.essayScore || 0}</td>
          <td>${total} / ${a.maxScore || 0}</td>
          <td>${pct}%</td>
          <td>${a.status === 'graded' ? 'معتمد' : 'بانتظار المراجعة'}</td>
        </tr>`;
      })
      .join('');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" dir="rtl" lang="ar">
<head><meta charset="utf-8"><title>تقرير النتائج</title>
<style>body{font-family:Cairo,Tahoma,sans-serif;direction:rtl}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right}th{background:#0A192F;color:#fff}</style>
</head><body>
<h2>${settings.teacherName} — تقرير نتائج الطلاب</h2>
<p>تاريخ التقرير: ${new Date().toISOString().slice(0, 10)}</p>
<table><thead><tr><th>الطالب</th><th>الامتحان</th><th>الموضوعي</th><th>المقالي</th><th>الدرجة</th><th>النسبة</th><th>الحالة</th></tr></thead><tbody>${rowsHtml}</tbody></table>
</body></html>`;
    const blob = new Blob(['\uFEFF' + html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'exam-results-report.doc';
    link.click();
    URL.revokeObjectURL(url);
    notify('success', 'تم تصدير تقرير النتائج بصيغة Word (.doc) بنجاح.');
  };

  const pendingHwCount = useMemo(
    () => homeworkSubmissions.filter((h) => h.status === 'submitted').length,
    [homeworkSubmissions]
  );

  const handleGradePaperPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paperImageDataUrl) {
      notify('error', 'يرجى اختيار صورة ورقة الامتحان أولاً.');
      return;
    }
    setPaperGrading(true);
    try {
      let answerKeySummary = '';
      let targetTitle = paperTitle.trim() || 'ورقة إجابة مصورة';
      let targetMax = paperMaxScore;

      if (paperExamId) {
        const ex = exams.find((x) => x.id === paperExamId);
        if (ex) {
          targetTitle = ex.title;
          targetMax = ex.totalMarks || paperMaxScore;
        }
        const snap = await getDoc(doc(db, 'examAnswerKeys', paperExamId));
        if (snap.exists()) {
          const answers = (snap.data() as ExamAnswerKey).answers;
          answerKeySummary = answers
            .map((a, i) => `${i + 1}. (${a.points}د) الإجابة: ${a.correctAnswer}`)
            .join('\n');
        }
      }

      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/grade-paper-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          imageBase64: paperImageDataUrl,
          mimeType: 'image/jpeg',
          answerKeySummary,
          maxScore: targetMax,
          title: targetTitle,
        }),
      });
      const data = (await resp.json()) as {
        detectedText?: string;
        suggestedScore?: number;
        feedback?: string;
        itemNotes?: string[];
        error?: string;
      };
      if (!resp.ok) {
        notify('error', data.error || 'تعذر تصحيح الورقة بالذكاء الاصطناعي.');
        return;
      }
      setPaperResult({
        detectedText: data.detectedText || '',
        suggestedScore: Number(data.suggestedScore) || 0,
        feedback: data.feedback || '',
        itemNotes: data.itemNotes || [],
      });
      notify('success', 'تم تحليل الورقة وتقدير الدرجة المقترحة!');
    } catch {
      notify('error', 'فشل الاتصال بخدمة تصحيح الأوراق.');
    } finally {
      setPaperGrading(false);
    }
  };

  const handleAiCheckHomework = async (hw: HomeworkSubmission) => {
    if (!hw.imageDataUrl) {
      notify('info', 'هذا الواجب لا يحتوي على صورة، يمكنك مراجعة النص واعتماد الدرجة مباشرة.');
      return;
    }
    setHwAiLoadingId(hw.id);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/grade-paper-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          imageBase64: hw.imageDataUrl,
          mimeType: 'image/jpeg',
          maxScore: hwMaxScores[hw.id] ?? hw.maxScore ?? 10,
          title: `${hw.subject} — ${hw.title}`,
        }),
      });
      const data = (await resp.json()) as {
        suggestedScore?: number;
        feedback?: string;
        error?: string;
      };
      if (!resp.ok) {
        notify('error', data.error || 'تعذر الفحص الآلي لصورة الواجب.');
        return;
      }
      if (typeof data.suggestedScore === 'number') {
        setHwScores((prev) => ({ ...prev, [hw.id]: data.suggestedScore! }));
      }
      if (data.feedback) {
        setHwNotes((prev) => ({ ...prev, [hw.id]: data.feedback! }));
      }
      notify('success', 'تم تحليل صورة الواجب واقتراح الدرجة والملاحظة.');
    } catch {
      notify('error', 'فشل الاتصال بخدمة تقييم الواجبات.');
    } finally {
      setHwAiLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar + Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'analytics'
                  ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              النتائج والتقارير ({attempts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('homework')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'homework'
                  ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              الواجبات المصورة ({pendingHwCount > 0 ? `${pendingHwCount} معلق` : homeworkSubmissions.length})
            </button>
          </div>

          {subTab === 'analytics' && (
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs"
            >
              <option value="">كل الامتحانات ({attempts.length})</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              setPaperResult(null);
              setPaperGraderOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 text-amber-900 dark:text-amber-300 px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>تصحيح ورقة بالكاميرا</span>
          </button>

          <button
            type="button"
            onClick={openRemedialModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>إنشاء تدريب علاجي من الأخطاء</span>
          </button>

          <button
            type="button"
            onClick={exportResultsCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4" />
            <span>تصدير Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={exportResultsWord}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4 text-[#C89B3C]" />
            <span>تصدير Word</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة / PDF</span>
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={settings.hideRankingFromStudents}
            onChange={async (e) => {
              await saveSettings({ ...settings, hideRankingFromStudents: e.target.checked });
              notify('info', e.target.checked ? 'تم إخفاء الترتيب عن الطلاب.' : 'تم إظهار الترتيب.');
              await onRefresh();
            }}
          />
          <span>إخفاء المقارنات والترتيب عن بوابة الطلاب</span>
        </label>
      </div>

      {/* TAB: HANDWRITTEN HOMEWORK QUEUE */}
      {subTab === 'homework' && (
        <div className="space-y-4">
          {homeworkSubmissions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-12 text-center text-sm text-slate-400">
              لا توجد واجبات مصورة مرسلة من الطلاب بعد.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {homeworkSubmissions.map((hw) => {
                const maxS = hwMaxScores[hw.id] ?? hw.maxScore ?? 10;
                const sc = hwScores[hw.id] ?? hw.score ?? 10;
                const fb = hwNotes[hw.id] ?? hw.teacherFeedback ?? '';
                return (
                  <div
                    key={hw.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">{hw.title}</h4>
                        <p className="text-xs text-slate-500">
                          {hw.studentName} · {hw.grade} · {hw.subject} · {hw.createdAt.slice(0, 10)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          hw.status === 'reviewed' ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {hw.status === 'reviewed' ? `● مصحح (${hw.score}/${hw.maxScore || 10})` : '● بانتظار المراجعة'}
                      </span>
                    </div>

                    {hw.imageDataUrl && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 max-h-64 flex items-center justify-center">
                        <img
                          src={hw.imageDataUrl}
                          alt={`واجب ${hw.studentName}`}
                          className="max-h-64 w-auto object-contain"
                        />
                      </div>
                    )}

                    {hw.textAnswer && (
                      <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 whitespace-pre-line">
                        {hw.textAnswer}
                      </p>
                    )}

                    {hw.notes && <p className="text-xs text-slate-500">ملاحظة الطالب: {hw.notes}</p>}

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="block font-semibold mb-1">الدرجة</label>
                        <input
                          type="number"
                          min={0}
                          max={maxS}
                          value={sc}
                          onChange={(e) => setHwScores((p) => ({ ...p, [hw.id]: Number(e.target.value) }))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">من الدرجة العظمى</label>
                        <input
                          type="number"
                          min={1}
                          value={maxS}
                          onChange={(e) => setHwMaxScores((p) => ({ ...p, [hw.id]: Number(e.target.value) }))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 tabular-nums"
                        />
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={fb}
                      onChange={(e) => setHwNotes((p) => ({ ...p, [hw.id]: e.target.value }))}
                      placeholder="ملاحظة وتوجيه تربوي للطالب..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {hw.imageDataUrl && (
                        <button
                          type="button"
                          disabled={hwAiLoadingId === hw.id}
                          onClick={() => void handleAiCheckHomework(hw)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] text-amber-800 dark:text-amber-300 px-3 py-1.5 text-xs font-bold"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{hwAiLoadingId === hw.id ? 'جاري الفحص...' : 'تقييم الصورة بمساعد جوجل'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewHomeworkSubmission(hw, {
                            score: sc,
                            maxScore: maxS,
                            teacherFeedback: fb,
                          });
                          await syncLeaderboardAfterRewards();
                          notify('success', `تم اعتماد واجب ${hw.studentName} وإضافة نقاط التميز.`);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-4 py-1.5 text-xs font-bold mr-auto"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>اعتماد التقييم</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'analytics' && (
        <>

      {/* Exam Analytics KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
          <p className="text-xs text-slate-500">التسليمات المكتملة</p>
          <p className="text-2xl font-display font-bold tabular-nums mt-1">{examAnalytics.totalSubmissions}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
          <p className="text-xs text-slate-500">متوسط الدرجات العام</p>
          <p className="text-2xl font-display font-bold tabular-nums mt-1 text-[#C89B3C]">{examAnalytics.avgPct}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
          <p className="text-xs text-slate-500">نسبة النجاح (≥ 50%)</p>
          <p className="text-2xl font-display font-bold tabular-nums mt-1 text-emerald-600">{examAnalytics.passRate}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
          <p className="text-xs text-slate-500">تسليمات تنتظر اعتماد المقالي</p>
          <p className="text-2xl font-display font-bold tabular-nums mt-1 text-amber-600">
            {examAnalytics.pendingEssayCount}
          </p>
        </div>
      </div>

      {/* Deep Exam Insights: Score Distribution + Hardest Questions + Skills/Lessons Needing Re-teaching */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Distribution */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <h3 className="text-sm font-display font-bold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#C89B3C]" />
            <span>توزيع مستويات الدرجات</span>
          </h3>
          {examAnalytics.totalSubmissions === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">ستظهر الرسوم البيانية فور تسليم الطلاب.</p>
          ) : (
            <div className="space-y-3">
              {examAnalytics.distribution.map((bucket) => {
                const pct = Math.round((bucket.count / Math.max(1, examAnalytics.totalSubmissions)) * 100);
                return (
                  <div key={bucket.label} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{bucket.label}</span>
                      <span className="font-bold tabular-nums">{bucket.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${bucket.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Most-Missed Questions */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <h3 className="text-sm font-display font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            <span>الأسئلة الأكثر إخفاقاً (تحتاج مراجعة)</span>
          </h3>
          {examAnalytics.hardestQuestions.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              تظهر تحليلات الأسئلة بعد تسليم الامتحانات المربوطة بتفصيل الأسئلة.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {examAnalytics.hardestQuestions.map((q, idx) => (
                <div key={idx} className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between gap-2">
                    <p className="font-semibold line-clamp-2">{q.prompt}</p>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        q.pct < 50 ? 'text-red-600' : 'text-amber-600'
                      }`}
                    >
                      {q.pct}% صح
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {q.skill || 'مهارة عامة'} {q.lesson ? `· ${q.lesson}` : ''} · ({q.correct}/{q.total} إجابة صحيحة)
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Skills & Lessons Mastery */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <h3 className="text-sm font-display font-bold flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#C89B3C]" />
            <span>إتقان المهارات والدروس</span>
          </h3>
          {examAnalytics.skillStats.length === 0 && examAnalytics.lessonStats.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              ستظهر المهارات والدروس التي تحتاج إعادة شرح تلقائياً.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs max-h-60 overflow-y-auto">
              {examAnalytics.lessonStats.map((l) => (
                <div key={`l-${l.name}`} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold truncate max-w-[70%]">درس: {l.name}</span>
                    <span className={`font-bold tabular-nums ${l.pct < 65 ? 'text-red-600' : 'text-emerald-600'}`}>
                      {l.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${l.pct < 65 ? 'bg-red-500' : 'bg-emerald-600'}`}
                      style={{ width: `${l.pct}%` }}
                    />
                  </div>
                </div>
              ))}
              {examAnalytics.skillStats.map((s) => (
                <div key={`s-${s.name}`} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300 truncate max-w-[70%]">مهارة: {s.name}</span>
                    <span className={`font-bold tabular-nums ${s.pct < 65 ? 'text-amber-600' : 'text-blue-600'}`}>
                      {s.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${s.pct < 65 ? 'bg-amber-500' : 'bg-blue-600'}`}
                      style={{ width: `${s.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Submissions, AI Essay Assist & Grading */}
      <div ref={gradingQueueRef} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-display font-bold">تسليمات الامتحانات الإلكترونية والتصحيح الذكي</h3>
            <span className="text-xs text-slate-400">يشمل مقارنة كل طالب بمستواه في الامتحان السابق</span>
          </div>
          {eligibleFullScoreAttempts.length > 0 && (
            <button
              type="button"
              disabled={awardingFullScores}
              onClick={handleBatchAwardFullScores}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold hover:bg-[#102A43] disabled:opacity-50"
            >
              <Trophy className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>
                {awardingFullScores
                  ? 'جاري المنح...'
                  : `مكافأة أصحاب الدرجات الكاملة (${eligibleFullScoreAttempts.length} · +25 نقطة)`}
              </span>
            </button>
          )}
        </div>
        {filteredAttempts.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">لا توجد تسليمات امتحانات مسجلة بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-3 px-4">الطالب والمقارنة</th>
                  <th className="py-3 px-4">الامتحان</th>
                  <th className="py-3 px-4">الموضوعي</th>
                  <th className="py-3 px-4">درجة المقالي</th>
                  <th className="py-3 px-4">ملاحظة للطالب</th>
                  <th className="py-3 px-4">الإجمالي</th>
                  <th className="py-3 px-4">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAttempts.map((a) => {
                  const delta = attemptDeltaMap.get(a.id);
                  const total = a.totalScore ?? a.objectiveScore ?? 0;
                  const pct = a.maxScore ? Math.round((total / a.maxScore) * 100) : 0;
                  const stu = students.find((s) => s.id === a.studentId);
                  const waResultUrl = stu?.parentPhone
                    ? buildWhatsAppUrl(
                        stu.parentPhone,
                        buildExamResultWhatsAppMessage({
                          parentName: stu.parentName,
                          studentName: a.studentName || stu.fullName,
                          examTitle: a.examTitle || 'امتحان',
                          score: total,
                          maxScore: a.maxScore || 0,
                          feedback: teacherNotes[a.id] || a.teacherFeedback,
                        })
                      )
                    : '';
                  return (
                    <React.Fragment key={a.id}>
                      <tr>
                        <td className="py-3 px-4">
                          <p className="font-semibold">{a.studentName}</p>
                          {delta !== null && delta !== undefined && (
                            <p
                              className={`text-[11px] font-bold tabular-nums ${
                                delta >= 0 ? 'text-emerald-600' : 'text-red-500'
                              }`}
                            >
                              {delta >= 0 ? `▲ +${delta}% عن السابق` : `▼ ${delta}% عن السابق`}
                            </p>
                          )}
                          {(a.tabSwitchCount || 0) > 0 && (
                            <p className="text-[11px] font-bold text-red-600 tabular-nums">
                              تنبيه مراقبة: غادر التبويب {a.tabSwitchCount} مرة
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4">{a.examTitle}</td>
                        <td className="py-3 px-4 tabular-nums">{a.objectiveScore ?? 0}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              step={0.5}
                              value={essayScores[a.id] ?? a.essayScore ?? 0}
                              onChange={(e) =>
                                setEssayScores((prev) => ({ ...prev, [a.id]: Number(e.target.value) }))
                              }
                              className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={aiGradingId === a.id}
                              onClick={() => handleAiEssayAssist(a)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 bg-[#C89B3C]/10 px-2 py-1 text-[11px] font-bold text-amber-900 dark:text-amber-300 whitespace-nowrap"
                              title="اقتراح تصحيح المقالي بالذكاء الاصطناعي"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>{aiGradingId === a.id ? '...' : 'تقييم ذكي'}</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={teacherNotes[a.id] ?? a.teacherFeedback ?? ''}
                            onChange={(e) =>
                              setTeacherNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                            }
                            placeholder="ملاحظة تربوية..."
                            className="w-40 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                          />
                        </td>
                        <td className="py-3 px-4 font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          <div>{total} / {a.maxScore || 0} ({pct}%)</div>
                          {(a.maxScore || 0) > 0 && total >= (a.maxScore || 0) && (
                            rewardedSourceIds.has(`exam_full_${a.id}`) ? (
                              <span className="block text-[11px] font-semibold text-[#C89B3C] mt-0.5">
                                تمت مكافأة الدرجة الكاملة (+25) ✓
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={awardingFullScores}
                                onClick={() => handleAwardFullScoreAttempt(a)}
                                className="mt-1 inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] px-2 py-0.5 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
                              >
                                <Trophy className="w-3 h-3 text-[#C89B3C]" />
                                <span>مكافأة +25 نقطة</span>
                              </button>
                            )
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            {waResultUrl && (
                              <a
                                href={waResultUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2 py-1.5 font-semibold whitespace-nowrap"
                                title="إرسال النتيجة لولي الأمر عبر واتساب"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {stu && isRealWhatsAppPhone(stu.parentPhone || stu.studentPhone) && (() => {
                              const stuAtt = attendance.filter((att) => att.studentId === stu.id);
                              const pres = stuAtt.filter((att) => att.status === 'present' || att.status === 'late').length;
                              const attPct = stuAtt.length ? Math.round((pres / stuAtt.length) * 100) : 100;
                              const stuExs = attempts.filter((att) => att.studentId === stu.id && (att.maxScore || 0) > 0);
                              const avgPct = stuExs.length
                                ? Math.round(
                                    stuExs.reduce((acc, att) => acc + ((att.totalScore ?? att.objectiveScore ?? 0) / (att.maxScore || 1)) * 100, 0) /
                                      stuExs.length
                                  )
                                : 0;
                              const currMonth = new Date().toISOString().slice(0, 7);
                              const paidMonth = payments
                                .filter((p) => p.studentId === stu.id && p.monthKey === currMonth)
                                .reduce((acc, p) => acc + (p.paidAmount || 0), 0);
                              const pts = pointRewards
                                .filter((r) => r.studentId === stu.id)
                                .reduce((acc, r) => acc + (r.points || 0), 0);
                              const hwCnt = homeworkSubmissions.filter((h) => h.studentId === stu.id).length;
                              const unifiedHref = buildWhatsAppUrl(
                                stu.parentPhone || stu.studentPhone || '',
                                buildUnifiedParentReportMessage({
                                  parentName: stu.parentName,
                                  studentName: stu.fullName,
                                  grade: stu.grade,
                                  subjects: stu.subjects || [],
                                  attendancePresent: pres,
                                  attendanceTotal: stuAtt.length,
                                  attendancePct: attPct,
                                  examAveragePct: avgPct,
                                  examCount: stuExs.length,
                                  homeworkSubmittedCount: hwCnt,
                                  excellencePoints: pts,
                                  totalPaid: paidMonth,
                                  monthlyFee: stu.monthlyFee || 250,
                                  senderPhone: getTeacherSenderWhatsAppPhone(settings),
                                })
                              );
                              return (
                                <a
                                  href={unifiedHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-2 py-1.5 font-bold whitespace-nowrap"
                                  title="إرسال التقرير الشامل (حضور + درجات + واجبات + مالي) لولي الأمر"
                                >
                                  <span>تقرير شامل</span>
                                </a>
                              );
                            })()}
                            {verifiedMap[a.id] ? (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {verifiedMap[a.id]}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleVerifyReceipt(a)}
                                className="inline-flex items-center gap-1 text-blue-600 hover:underline whitespace-nowrap"
                                title="التحقق من التوقيع الأمني"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>تحقق</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSaveEssayGrade(a)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 font-semibold whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span>اعتماد</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {aiSuggestions[a.id] && (
                        <tr className="bg-amber-50/40 dark:bg-amber-950/15">
                          <td colSpan={7} className="px-4 py-2.5 text-[11px] space-y-1">
                            <p className="font-bold text-amber-900 dark:text-amber-300">
                              مقترح التقييم الذكي للأسئلة المقالية (للمراجعة قبل الاعتماد):
                            </p>
                            {Object.entries(aiSuggestions[a.id]).map(([qid, sug]) => (
                              <p key={qid} className="text-slate-600 dark:text-slate-300">
                                • مقترح {sug.suggestedScore}/{sug.maxPoints} درجة — {sug.feedback}
                              </p>
                            ))}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Closed-Loop Remedial Pre/Post Improvement Tracker */}
      <div ref={remedialSectionRef} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#C89B3C]" />
              <span>نتائج الدورة التعليمية المغلقة (التدريبات العلاجية والتحسن)</span>
            </h3>
            <p className="text-xs text-slate-400">
              قياس تطور مستوى الطلاب بعد إتمام التدريب العلاجي مقارنة بدرجة الامتحان الأصلي
            </p>
          </div>
          <button
            type="button"
            onClick={openRemedialModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-300"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>إرسال تدريب علاجي جديد</span>
          </button>
        </div>

        {remedialAssignments.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            لم يتم إرسال تدريبات علاجية بعد. اضغط على "إنشاء تدريب علاجي من الأخطاء" لبدء الدورة المغلقة.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2 px-3">الطالب</th>
                  <th className="py-2 px-3">التدريب العلاجي</th>
                  <th className="py-2 px-3">درجة ما قبل العلاج</th>
                  <th className="py-2 px-3">درجة ما بعد العلاج</th>
                  <th className="py-2 px-3">التحسن</th>
                  <th className="py-2 px-3">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {remedialAssignments.slice(0, 20).map((rem) => {
                  const delta =
                    typeof rem.postScorePct === 'number' ? rem.postScorePct - rem.preScorePct : null;
                  return (
                    <tr key={rem.id}>
                      <td className="py-2.5 px-3 font-semibold">{rem.studentName}</td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium">{rem.title}</p>
                        <p className="text-[11px] text-slate-400">{rem.weakLessons.join(' · ')}</p>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">{rem.preScorePct}%</td>
                      <td className="py-2.5 px-3 tabular-nums font-bold">
                        {typeof rem.postScorePct === 'number' ? `${rem.postScorePct}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums font-bold">
                        {delta !== null ? (
                          <span className={delta >= 0 ? 'text-emerald-600' : 'text-red-500'}>
                            {delta >= 0 ? `+${delta}%` : `${delta}%`}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`font-bold ${
                            rem.status === 'completed' ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          {rem.status === 'completed' ? 'مكتمل ✓' : 'بانتظار حل الطالب'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Group Performance Chart & Teacher-Only Student Ranking */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
          <h3 className="text-base font-display font-bold mb-4 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#C89B3C]" />
            <span>متوسط الدرجات ونسب النجاح لكل مجموعة</span>
          </h3>
          <div className="space-y-3">
            {groupStats
              .filter((g) => g.studentCount > 0)
              .map((g) => (
                <div key={g.group.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold truncate max-w-[65%]">{g.group.name}</span>
                    <span className="tabular-nums text-slate-500">
                      المتوسط: {g.avgPct}% · النجاح: {g.passRate}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#C89B3C] rounded-full"
                      style={{ width: `${g.avgPct}%` }}
                    />
                  </div>
                </div>
              ))}
            {groupStats.every((g) => g.studentCount === 0) && (
              <p className="text-xs text-slate-400 text-center py-6">
                ستظهر إحصائيات المجموعات تلقائياً عند تسجيل طلاب وأداء امتحانات.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
          <h3 className="text-base font-display font-bold mb-4 flex items-center gap-2">
            <Award className="w-4 h-4 text-[#C89B3C]" />
            <span>متابعة مستويات الطلاب (خاص بالمعلم فقط)</span>
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-72 overflow-y-auto">
            {rankedStudents.map((row, idx) => (
              <div key={row.student.id} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#0A192F] text-[#D4AF37] flex items-center justify-center font-bold tabular-nums">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{row.student.fullName}</p>
                    <p className="text-slate-400">{row.student.grade} · حضور {row.presentRate}%</p>
                  </div>
                </div>
                <span className="font-bold tabular-nums text-sm text-[#C89B3C]">{row.pct}%</span>
              </div>
            ))}
            {rankedStudents.length === 0 && (
              <p className="text-center text-slate-400 py-6">لا يوجد طلاب بعد.</p>
            )}
          </div>
        </div>
      </div>

      {/* Financial & Attendance Summary Footer */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs tabular-nums">
        <div>
          <span className="text-slate-500">إجمالي سجلات الحضور</span>
          <p className="text-lg font-bold mt-1">{attendance.length}</p>
        </div>
        <div>
          <span className="text-slate-500">نسبة الحضور الكلية</span>
          <p className="text-lg font-bold mt-1">
            {attendance.length > 0
              ? Math.round((attendance.filter((a) => a.status === 'present').length / attendance.length) * 100)
              : 0}
            %
          </p>
        </div>
        <div>
          <span className="text-slate-500">الدفعات المالية المسجلة</span>
          <p className="text-lg font-bold mt-1">{payments.length}</p>
        </div>
        <div>
          <span className="text-slate-500">إجمالي التحصيل</span>
          <p className="text-lg font-bold mt-1">
            {payments.reduce((acc, p) => acc + p.paidAmount, 0).toLocaleString('ar-EG')} ج.م
          </p>
        </div>
      </div>

      {/* Close analytics tab wrapper */}
      </>
      )}

      {/* AI Camera / Photo Paper Grader Modal */}
      {paperGraderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleGradePaperPhoto}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-[#C89B3C]" />
                <h3 className="text-base font-display font-bold">تصحيح ورقة امتحان أو واجب بالكاميرا</h3>
              </div>
              <button
                type="button"
                onClick={() => setPaperGraderOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">مطابقة بنموذج امتحان (اختياري)</label>
                <select
                  value={paperExamId}
                  onChange={(e) => setPaperExamId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option value="">تصحيح حر بدون نموذج</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">عنوان الورقة</label>
                <input
                  type="text"
                  value={paperTitle}
                  onChange={(e) => setPaperTitle(e.target.value)}
                  placeholder="مثال: اختبار الشهر الورقي"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">الدرجة العظمى</label>
                <input
                  type="number"
                  min={1}
                  value={paperMaxScore}
                  onChange={(e) => setPaperMaxScore(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">التقاط أو رفع صورة الورقة</label>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onloadend = () => {
                    if (typeof reader.result === 'string') setPaperImageDataUrl(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
                className="w-full text-xs"
              />
            </div>

            {paperImageDataUrl && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-56 flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                <img src={paperImageDataUrl} alt="الورقة المرفوعة" className="max-h-56 w-auto object-contain" />
              </div>
            )}

            {paperResult && (
              <div className="rounded-xl border border-[#C89B3C]/60 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">نتيجة الفحص الآلي</span>
                  <span className="text-base font-display font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    الدرجة المقترحة: {paperResult.suggestedScore} / {paperMaxScore}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-200">{paperResult.feedback}</p>
                {paperResult.itemNotes.length > 0 && (
                  <ul className="list-disc pr-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {paperResult.itemNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}
                {paperResult.detectedText && (
                  <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">
                    النص المقروء من الورقة: {paperResult.detectedText}
                  </p>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaperGraderOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إغلاق
              </button>
              <button
                type="submit"
                disabled={paperGrading || !paperImageDataUrl}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-bold disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{paperGrading ? 'جاري قراءة وتصحيح الورقة...' : 'تحليل وتصحيح الصورة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Generate Remedial Assignment Modal */}
      {remedialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleGenerateAndSendRemedial}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-display font-bold">توليد وإرسال تدريب علاجي مستهدف</h3>
            <p className="text-xs text-slate-500">
              سيقوم النظام باستخلاص الدروس والمهارات الأقل إتقاناً وإنشاء تدريب مخصص وإرساله مباشرة لبوابات الطلاب المحددين.
            </p>

            <div>
              <label className="block text-xs font-semibold mb-1">عنوان التدريب العلاجي</label>
              <input
                type="text"
                required
                value={remedialTitle}
                onChange={(e) => setRemedialTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">عدد الأسئلة العلاجية</label>
              <input
                type="number"
                min={3}
                max={15}
                value={remedialCount}
                onChange={(e) => setRemedialCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                الطلاب المستهدفون ({remedialStudentIds.length} محدد)
              </label>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5 text-xs">
                {students
                  .filter((s) => !s.isArchived)
                  .map((s) => {
                    const checked = remedialStudentIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setRemedialStudentIds((prev) =>
                                checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                              )
                            }
                          />
                          <span className="font-semibold">{s.fullName}</span>
                        </span>
                        <span className="text-slate-400">{s.grade}</span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRemedialModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={generatingRemedial}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-bold disabled:opacity-60"
              >
                {generatingRemedial ? 'جاري التوليد والإرسال...' : 'توليد وإرسال للطلاب'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
