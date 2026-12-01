import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Gift,
  History,
  MessageCircle,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import type {
  DiplomaCompetition,
  DiplomaMcqQuestion,
  DiplomaMember,
  DiplomaRewardItem,
} from '../../types';
import {
  adminAdjustDiplomaMemberPoints,
  awardDiplomaPoints,
  deleteDiplomaCompetitionById,
  deleteDiplomaRewardItemById,
  generateDiplomaMcqExam,
  logDiplomaActivity,
  makeCertificateCode,
  makeId,
  redeemDiplomaRewardItem,
  saveDiplomaCompetition,
  saveDiplomaRewardItem,
  saveVerifiedCertificate,
  sendScopedDiplomaNotification,
  submitDiplomaCompetitionEntry,
  updateDiplomaRewardRedemptionStatus,
} from '../../services/platformService';
import { buildDiplomaTopStudentWhatsAppMessage, buildWhatsAppUrl, isValidWhatsAppPhone } from '../../lib/whatsapp';
import { getShareableAppOrigin } from '../../lib/clipboard';
import { DiplomaPrintTemplates, type DiplomaPrintPayload } from './DiplomaPrintTemplates';
import { canAccessCourse, canAccessDepartment, hasDiplomaPerm, type DiplomaSharedContext } from './diplomaTypes';

interface DiplomaCompetitionsViewProps {
  ctx: DiplomaSharedContext;
}

export const DiplomaCompetitionsView: React.FC<DiplomaCompetitionsViewProps> = ({ ctx }) => {
  const [subTab, setSubTab] = useState<'podium' | 'arena' | 'duels' | 'store' | 'points_admin'>('podium');
  const [rankingScope, setRankingScope] = useState<'all_time' | 'monthly' | 'weekly'>('all_time');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [printPayload, setPrintPayload] = useState<DiplomaPrintPayload | null>(null);

  // Active Competition Runner
  const [runningComp, setRunningComp] = useState<DiplomaCompetition | null>(null);
  const [compAnswers, setCompAnswers] = useState<Record<string, number>>({});
  const [compSecondsLeft, setCompSecondsLeft] = useState(0);
  const [compStartedAt, setCompStartedAt] = useState(0);
  const [submittingComp, setSubmittingComp] = useState(false);

  // Admin Live Arena Builder Modal
  const [arenaModalOpen, setArenaModalOpen] = useState(false);
  const [arenaTitle, setArenaTitle] = useState('');
  const [arenaDeptId, setArenaDeptId] = useState('');
  const [arenaCourseId, setArenaCourseId] = useState('');
  const [arenaSourceIds, setArenaSourceIds] = useState<string[]>([]);
  const [arenaQCount, setArenaQCount] = useState(8);
  const [arenaDurationMin, setArenaDurationMin] = useState(10);
  const [arenaRewardPts, setArenaRewardPts] = useState(40);
  const [creatingComp, setCreatingComp] = useState(false);

  // Student 1v1 Duel Builder Modal
  const [duelModalOpen, setDuelModalOpen] = useState(false);
  const [duelOpponentUid, setDuelOpponentUid] = useState('');
  const [duelCourseId, setDuelCourseId] = useState('');
  const [duelQCount, setDuelQCount] = useState(5);
  const [duelRewardPts, setDuelRewardPts] = useState(25);

  // Manual Points Grant/Deduct (Admin)
  const [targetMemberUid, setTargetMemberUid] = useState('');
  const [pointsDelta, setPointsDelta] = useState(20);
  const [pointsReason, setPointsReason] = useState('');
  const [savingPoints, setSavingPoints] = useState(false);

  // Reward Store Builder (Admin)
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [rwTitle, setRwTitle] = useState('');
  const [rwDesc, setRwDesc] = useState('');
  const [rwCost, setRwCost] = useState(80);
  const [rwStock, setRwStock] = useState(10);
  const [rwCat, setRwCat] = useState<DiplomaRewardItem['category']>('certificate');
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  const canManageArena =
    ctx.isOwner ||
    hasDiplomaPerm(ctx, 'competitions_manage') ||
    hasDiplomaPerm(ctx, 'exams') ||
    hasDiplomaPerm(ctx, 'students_manage');
  const canAdjustPoints =
    ctx.isOwner ||
    hasDiplomaPerm(ctx, 'competitions_manage') ||
    hasDiplomaPerm(ctx, 'students_manage');

  const accessibleCourses = useMemo(
    () => ctx.courses.filter((c) => canAccessCourse(ctx, c) && !c.archived),
    [ctx]
  );

  const allAttempts = useMemo(
    () => (ctx.departmentAttempts.length > 0 ? ctx.departmentAttempts : ctx.attempts),
    [ctx.departmentAttempts, ctx.attempts]
  );

  // Compute Podium & Member Metrics with Badges
  const rankedMembers = useMemo(() => {
    const now = Date.now();
    const cutoffMs =
      rankingScope === 'weekly'
        ? now - 7 * 86400000
        : rankingScope === 'monthly'
        ? now - 30 * 86400000
        : 0;

    return ctx.members
      .filter((m) => m.active !== false)
      .filter((m) =>
        deptFilter === 'all' ? canAccessDepartment(ctx, m.departmentId) : m.departmentId === deptFilter
      )
      .map((m) => {
        const myAtts = allAttempts.filter((a) => a.ownerUid === m.uid);
        const recentAtts = myAtts.filter((a) => new Date(a.createdAt).getTime() >= cutoffMs);
        const periodPointLogs = ctx.pointLogs.filter(
          (l) => l.targetUid === m.uid && l.deltaPoints > 0 && new Date(l.createdAt).getTime() >= cutoffMs
        );
        const periodPoints =
          rankingScope === 'all_time'
            ? m.points || 0
            : periodPointLogs.reduce((s, l) => s + l.deltaPoints, 0) +
              recentAtts.filter((a) => a.passed).length * 20;

        const avgScorePct =
          myAtts.length > 0
            ? Math.round(myAtts.reduce((s, a) => s + (a.scorePct || 0), 0) / myAtts.length)
            : 0;
        const has100 = myAtts.some((a) => a.scorePct === 100);
        const qnaRepliesCount = ctx.qnaQuestions.filter((q) => q.authorUid === m.uid).length;
        const autoBadges: string[] = [...(m.earnedBadges || [])];
        if (has100 && !autoBadges.includes('قناص الدرجة الكاملة 100%')) autoBadges.push('قناص الدرجة الكاملة 100%');
        if ((m.studyStreakDays || 0) >= 7 && !autoBadges.includes('سلسلة التزام 7 أيام')) autoBadges.push('سلسلة التزام 7 أيام');
        if (qnaRepliesCount >= 2 && !autoBadges.includes('مشارك نشط في Q&A')) autoBadges.push('مشارك نشط في Q&A');
        return {
          member: m,
          displayPoints: periodPoints,
          avgScorePct,
          examCount: myAtts.length,
          badges: autoBadges,
        };
      })
      .sort(
        (a, b) =>
          b.displayPoints - a.displayPoints ||
          b.avgScorePct - a.avgScorePct ||
          (b.member.studyStreakDays || 0) - (a.member.studyStreakDays || 0)
      );
  }, [ctx, deptFilter, rankingScope, allAttempts]);

  // Departments & Tracks League
  const deptLeague = useMemo(() => {
    return ctx.departments
      .filter((d) => !d.isShared && !d.archived && canAccessDepartment(ctx, d.id))
      .map((d) => {
        const dMembers = ctx.members.filter((m) => m.active !== false && m.departmentId === d.id);
        const totalPoints = dMembers.reduce((s, m) => s + (m.points || 0), 0);
        const dAttempts = allAttempts.filter((a) => a.departmentId === d.id);
        const avgExamPct =
          dAttempts.length > 0
            ? Math.round(dAttempts.reduce((s, a) => s + (a.scorePct || 0), 0) / dAttempts.length)
            : 0;
        const topMember = [...dMembers].sort((a, b) => (b.points || 0) - (a.points || 0))[0];
        return {
          dept: d,
          membersCount: dMembers.length,
          totalPoints,
          avgPerMember: dMembers.length > 0 ? Math.round(totalPoints / dMembers.length) : 0,
          avgExamPct,
          topMember,
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints || b.avgExamPct - a.avgExamPct);
  }, [ctx, allAttempts]);

  // Competition Timer
  useEffect(() => {
    if (!runningComp || compSecondsLeft <= 0) return;
    const t = window.setInterval(() => {
      setCompSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [runningComp, compSecondsLeft]);

  const liveArenas = useMemo(
    () =>
      ctx.competitions
        .filter((c) => c.competitionType !== 'duel_1v1')
        .filter((c) => !c.departmentId || canAccessDepartment(ctx, c.departmentId)),
    [ctx]
  );

  const duelChallenges = useMemo(
    () =>
      ctx.competitions.filter(
        (c) =>
          c.competitionType === 'duel_1v1' &&
          (ctx.isOwner ||
            hasDiplomaPerm(ctx, 'competitions_manage') ||
            c.challengerUid === ctx.currentUserUid ||
            c.opponentUid === ctx.currentUserUid ||
            !c.departmentId ||
            canAccessDepartment(ctx, c.departmentId))
      ),
    [ctx]
  );

  const arenaCourseSources = useMemo(() => {
    const c = accessibleCourses.find((x) => x.id === arenaCourseId);
    if (!c) return ctx.sources;
    return ctx.sources.filter((s) => s.courseId === c.id || s.courseName === c.name);
  }, [ctx.sources, accessibleCourses, arenaCourseId]);

  const handleLaunchLiveArena = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arenaTitle.trim()) return;
    setCreatingComp(true);
    try {
      const course = accessibleCourses.find((c) => c.id === arenaCourseId) || accessibleCourses[0];
      const dept = ctx.departments.find((d) => d.id === arenaDeptId);
      const chosenSources = ctx.sources.filter((s) => arenaSourceIds.includes(s.id));
      const bankPool: DiplomaMcqQuestion[] = ctx.questionBank
        .filter((q) => !course || q.courseId === course.id || q.courseName === course.name)
        .filter((q) => q.questionType === 'mcq' || q.questionType === 'true_false')
        .slice(0, arenaQCount)
        .map((q) => ({
          id: q.id,
          questionType: q.questionType,
          prompt: q.prompt,
          options: q.options || ['صح', 'خطأ'],
          correctIndex: q.correctIndex ?? 0,
          correctAnswer: q.correctAnswer || q.options?.[q.correctIndex ?? 0] || '',
          explanation: q.explanation || '',
          focusTip: q.focusTip || '',
          courseName: q.courseName,
          marks: q.marks || 1,
        }));

      let questions = bankPool;
      if (questions.length < 3 || chosenSources.length > 0) {
        const combinedText = chosenSources
          .map((s) => `${s.title}\n${s.extractedText || s.summary || ''}`)
          .join('\n\n')
          .trim();
        if (combinedText.length >= 30) {
          const gen = await generateDiplomaMcqExam({
            title: arenaTitle.trim(),
            departmentName: dept?.name,
            courseName: course?.name || 'أصول التربية',
            bookName: chosenSources.map((x) => x.title).join(' + '),
            sourceText: combinedText,
            questionCount: arenaQCount,
            mode: 'standard',
            questionStyle: 'mixed',
            dueMistakes: [],
          });
          if (gen.questions.length > 0) {
            questions = gen.questions;
          }
        }
      }

      if (questions.length === 0) {
        ctx.notify('error', 'اختر ملفات من المكتبة أو تأكد من وجود أسئلة اختيار من متعدد في بنك المادة.');
        return;
      }

      const now = new Date().toISOString();
      const comp: DiplomaCompetition = {
        id: makeId('dcmp'),
        title: arenaTitle.trim(),
        competitionType: 'live_arena',
        departmentId: dept?.id,
        departmentName: dept?.name,
        courseId: course?.id,
        courseName: course?.name || 'التربوي',
        sourceIds: arenaSourceIds.slice(0, 20),
        challengerUid: ctx.currentUserUid,
        challengerName: ctx.currentUserName,
        questions,
        durationSeconds: Math.max(60, arenaDurationMin * 60),
        status: 'open',
        entries: [],
        rewardPoints: arenaRewardPts,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await saveDiplomaCompetition(comp);
      ctx.onPatchLocalState({ diplomaCompetitions: [saved, ...ctx.competitions] });
      void sendScopedDiplomaNotification({
        departmentId: saved.departmentId,
        courseId: saved.courseId,
        kind: 'competition_alert',
        title: `مسابقة مباشرة جديدة: ${saved.title}`,
        body: `مادة ${saved.courseName} · الجائزة +${saved.rewardPoints} نقطة. ادخل الآن للمنافسة!`,
        linkTab: 'competitions',
        linkEntityId: saved.id,
      });
      setArenaModalOpen(false);
      setArenaTitle('');
      setArenaSourceIds([]);
      ctx.notify('success', `تم إطلاق مسابقة "${saved.title}" بـ ${saved.questions.length} سؤال.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إطلاق المسابقة.');
    } finally {
      setCreatingComp(false);
    }
  };

  const handleLaunchDuel = async (e: React.FormEvent) => {
    e.preventDefault();
    const opponent = ctx.members.find((m) => m.uid === duelOpponentUid);
    if (!opponent) {
      ctx.notify('error', 'اختر زميلاً لمنافسته في نفس التخصص أولاً.');
      return;
    }
    const course = accessibleCourses.find((c) => c.id === duelCourseId) || accessibleCourses[0];
    setCreatingComp(true);
    try {
      let questions: DiplomaMcqQuestion[] = ctx.questionBank
        .filter((q) => !course || q.courseId === course.id || q.courseName === course.name)
        .filter((q) => q.questionType === 'mcq' || q.questionType === 'true_false')
        .slice(0, duelQCount)
        .map((q) => ({
          id: q.id,
          questionType: q.questionType,
          prompt: q.prompt,
          options: q.options || ['صح', 'خطأ'],
          correctIndex: q.correctIndex ?? 0,
          correctAnswer: q.correctAnswer || q.options?.[q.correctIndex ?? 0] || '',
          explanation: q.explanation || '',
          focusTip: q.focusTip || '',
          courseName: q.courseName,
          marks: q.marks || 1,
        }));

      if (questions.length < 3) {
        const courseSrcs = ctx.sources.filter(
          (s) => !course || s.courseId === course.id || s.courseName === course.name
        );
        const text = courseSrcs
          .map((s) => `${s.title}\n${s.extractedText || s.summary || ''}`)
          .join('\n\n')
          .trim();
        if (text.length >= 30) {
          const gen = await generateDiplomaMcqExam({
            title: `تحدي 1 ضد 1 — ${course?.name || 'التربوي'}`,
            departmentName: ctx.memberProfile?.departmentName,
            courseName: course?.name || 'أصول التربية',
            sourceText: text,
            questionCount: duelQCount,
            mode: 'standard',
            questionStyle: 'mcq4',
            dueMistakes: [],
          });
          questions = gen.questions;
        }
      }

      if (questions.length === 0) {
        ctx.notify('error', 'لا توجد أسئلة أو ملفات كافية داخل هذه المادة لبدء التحدي.');
        return;
      }

      const now = new Date().toISOString();
      const comp: DiplomaCompetition = {
        id: makeId('dcmp'),
        title: `تحدي ${ctx.currentUserName} × ${opponent.displayName}`,
        competitionType: 'duel_1v1',
        departmentId: ctx.memberProfile?.departmentId || opponent.departmentId,
        departmentName: ctx.memberProfile?.departmentName || opponent.departmentName,
        courseId: course?.id,
        courseName: course?.name || 'التربوي',
        challengerUid: ctx.currentUserUid,
        challengerName: ctx.currentUserName,
        opponentUid: opponent.uid,
        opponentName: opponent.displayName,
        questions,
        durationSeconds: Math.max(90, duelQCount * 45),
        status: 'open',
        entries: [],
        rewardPoints: duelRewardPts,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await saveDiplomaCompetition(comp);
      ctx.onPatchLocalState({ diplomaCompetitions: [saved, ...ctx.competitions] });
      void sendScopedDiplomaNotification({
        recipientUid: opponent.uid,
        departmentId: saved.departmentId,
        kind: 'competition_alert',
        title: `تحدي جديد من ${ctx.currentUserName}!`,
        body: `يتحداك في مادة ${saved.courseName} (${saved.questions.length} أسئلة) على +${saved.rewardPoints} نقطة.`,
        linkTab: 'competitions',
        linkEntityId: saved.id,
      });
      setDuelModalOpen(false);
      ctx.notify('success', `تم إرسال التحدي إلى ${opponent.displayName}. يمكنك بدء الحل الآن!`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إنشاء التحدي.');
    } finally {
      setCreatingComp(false);
    }
  };

  const handleSubmitCompetitionAttempt = async () => {
    if (!runningComp) return;
    setSubmittingComp(true);
    try {
      const correctCount = runningComp.questions.reduce(
        (s, q) => s + (compAnswers[q.id] === q.correctIndex ? 1 : 0),
        0
      );
      const totalQuestions = Math.max(1, runningComp.questions.length);
      const scorePct = Math.round((correctCount / totalQuestions) * 100);
      const durationSeconds = Math.max(3, Math.round((Date.now() - compStartedAt) / 1000));
      const updated = await submitDiplomaCompetitionEntry({
        competition: runningComp,
        entry: {
          uid: ctx.currentUserUid,
          displayName: ctx.currentUserName,
          departmentId: ctx.memberProfile?.departmentId,
          departmentName: ctx.memberProfile?.departmentName,
          scorePct,
          correctCount,
          totalQuestions,
          durationSeconds,
          completedAt: new Date().toISOString(),
        },
      });
      ctx.onPatchLocalState({
        diplomaCompetitions: ctx.competitions.map((c) => (c.id === updated.id ? updated : c)),
      });
      setRunningComp(null);
      ctx.notify('success', `تم تسجيل نتيجتك في المسابقة: ${scorePct}% (${correctCount}/${totalQuestions}) في ${durationSeconds} ث!`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ نتيجة المسابقة.');
    } finally {
      setSubmittingComp(false);
    }
  };

  const handleFinalizeArenaWinner = async (comp: DiplomaCompetition) => {
    if (comp.entries.length === 0) {
      ctx.notify('error', 'لم يسجل أي متسابق نتيجته في هذه الجولة بعد.');
      return;
    }
    const sorted = [...comp.entries].sort(
      (a, b) => b.scorePct - a.scorePct || a.durationSeconds - b.durationSeconds
    );
    const winner = sorted[0];
    const updated: DiplomaCompetition = {
      ...comp,
      status: 'completed',
      winnerUid: winner.uid,
      winnerName: winner.displayName,
      updatedAt: new Date().toISOString(),
    };
    await saveDiplomaCompetition(updated);
    if (comp.rewardPoints > 0) {
      await awardDiplomaPoints(winner.uid, comp.rewardPoints, {
        reason: `الفوز بالمركز الأول في مسابقة: ${comp.title}`,
        sourceType: 'competition',
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
      });
    }
    ctx.onPatchLocalState({
      diplomaCompetitions: ctx.competitions.map((c) => (c.id === updated.id ? updated : c)),
    });
    ctx.notify('success', `تم اعتماد فوز ${winner.displayName} ومنحه +${comp.rewardPoints} نقطة!`);
  };

  const handleAdminManualPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = ctx.members.find((m) => m.uid === targetMemberUid);
    if (!target || !pointsReason.trim()) {
      ctx.notify('error', 'اختر العضو واكتب سبب التعديل أولاً.');
      return;
    }
    setSavingPoints(true);
    try {
      const res = await adminAdjustDiplomaMemberPoints({
        member: target,
        deltaPoints: pointsDelta,
        reason: pointsReason.trim(),
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
      });
      ctx.onPatchLocalState({
        diplomaMembers: ctx.members.map((m) => (m.uid === res.member.uid ? res.member : m)),
        diplomaPointLogs: [res.log, ...ctx.pointLogs],
      });
      setPointsReason('');
      ctx.notify('success', `تم تعديل نقاط ${target.displayName} (${pointsDelta > 0 ? '+' : ''}${pointsDelta}).`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر تعديل النقاط.');
    } finally {
      setSavingPoints(false);
    }
  };

  const handleSaveRewardItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rwTitle.trim()) return;
    const saved = await saveDiplomaRewardItem({
      id: makeId('drwd'),
      title: rwTitle.trim(),
      description: rwDesc.trim() || undefined,
      pointsCost: rwCost,
      stock: rwStock,
      category: rwCat,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    ctx.onPatchLocalState({ diplomaRewardItems: [saved, ...ctx.rewardItems] });
    setRewardModalOpen(false);
    setRwTitle('');
    setRwDesc('');
    ctx.notify('success', `تمت إضافة مكافأة "${saved.title}" إلى متجر التربوي.`);
  };

  const handleRedeemItem = async (item: DiplomaRewardItem) => {
    const me = ctx.memberProfile || ctx.members.find((m) => m.uid === ctx.currentUserUid);
    if (!me) {
      ctx.notify('error', 'هذا الاستبدال متاح لحسابات طلاب الدبلومة المفعلين.');
      return;
    }
    setRedeemingId(item.id);
    try {
      const res = await redeemDiplomaRewardItem({ item, member: me });
      ctx.onPatchLocalState({
        diplomaMembers: ctx.members.map((m) => (m.uid === res.updatedMember.uid ? res.updatedMember : m)),
        diplomaRewardItems: ctx.rewardItems.map((i) => (i.id === res.updatedItem.id ? res.updatedItem : i)),
        diplomaRewardRedemptions: [res.redemption, ...ctx.rewardRedemptions],
      });
      ctx.notify('success', `تم تقديم طلب استبدال "${item.title}" وخصم ${item.pointsCost} نقطة!`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر استبدال المكافأة.');
    } finally {
      setRedeemingId(null);
    }
  };

  const formatSec = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      {/* Sub Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-1 gap-1">
          {[
            { id: 'podium' as const, label: 'أوائل القسم ودوري التخصصات', icon: Crown },
            { id: 'arena' as const, label: `مسابقات مباشرة (${liveArenas.length})`, icon: Trophy },
            { id: 'duels' as const, label: `تحديات 1 ضد 1 (${duelChallenges.length})`, icon: Swords },
            { id: 'store' as const, label: `متجر المكافآت (${ctx.rewardItems.filter((i) => i.active).length})`, icon: Gift },
            ...(canAdjustPoints
              ? [{ id: 'points_admin' as const, label: 'منح النقاط وسجلها', icon: ShieldCheck }]
              : []),
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                  subTab === t.id
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDuelModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] px-3.5 py-2 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37] whitespace-nowrap shrink-0"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>تحدَّ زميلاً 1 ضد 1</span>
          </button>
          {canManageArena && (
            <button
              type="button"
              onClick={() => setArenaModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>إطلاق مسابقة للقسم</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Quiz Runner inside Arena / Duel */}
      {runningComp && (
        <div className="rounded-2xl border-2 border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <p className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]">
                جولة تنافسية حية · {runningComp.courseName} · +{runningComp.rewardPoints} نقطة للفائز
              </p>
              <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                {runningComp.title}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 font-mono text-sm font-bold flex items-center gap-1.5 tabular-nums">
                <Clock className="w-4 h-4" />
                <span>{formatSec(compSecondsLeft)}</span>
              </span>
              <button
                type="button"
                onClick={() => setRunningComp(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                انسحاب
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {runningComp.questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {idx + 1}. {q.prompt}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(q.options || []).map((opt, oIdx) => {
                    const chosen = compAnswers[q.id] === oIdx;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => setCompAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                        className={`text-right rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          chosen
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#C89B3C]'
                            : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={submittingComp}
              onClick={() => void handleSubmitCompetitionAttempt()}
              className="rounded-xl bg-[#0A192F] text-white px-6 py-2.5 text-sm font-bold"
            >
              {submittingComp ? 'جاري احتساب السرعة والدقة...' : 'تسليم جولة التحدي'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: Top-of-Dept Podium & Departments League */}
      {subTab === 'podium' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Crown className="w-5 h-5 text-[#C89B3C]" />
                  <span>منصة التتويج — أوائل القسم والدبلومة التربوية</span>
                </h2>
                <p className="text-xs text-slate-500">
                  يتصدر أعلى طالب بالنقاط والنتائج التراكمية مع توثيق الشارة والشهادة وتهنئة الواتساب.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">كل التخصصات</option>
                  {ctx.departments
                    .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-50 dark:bg-slate-900">
                  {[
                    { id: 'all_time' as const, label: 'الترتيب العام' },
                    { id: 'monthly' as const, label: 'الشهري' },
                    { id: 'weekly' as const, label: 'الأسبوعي' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setRankingScope(s.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        rankingScope === s.id ? 'bg-[#0A192F] text-[#D4AF37]' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {rankedMembers.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">لا يوجد طلاب مسجلون في هذا النطاق بعد.</p>
            ) : (
              <>
                {/* Top 3 Podium Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {rankedMembers.slice(0, 3).map((item, idx) => {
                    const rank = idx + 1;
                    const rankTitle = rank === 1 ? 'المركز الأول' : rank === 2 ? 'المركز الثاني' : 'المركز الثالث';
                    const phone = item.member.phone || '';
                    const waUrl = isValidWhatsAppPhone(phone)
                      ? buildWhatsAppUrl(
                          phone,
                          buildDiplomaTopStudentWhatsAppMessage({
                            fullName: item.member.displayName,
                            rank,
                            departmentName: item.member.departmentName,
                            points: item.displayPoints,
                            avgScorePct: item.avgScorePct,
                            badgeTitle: item.badges[0] || rankTitle,
                            platformUrl: getShareableAppOrigin(),
                          })
                        )
                      : '';

                    return (
                      <div
                        key={item.member.uid}
                        className={`rounded-2xl border p-5 space-y-3 ${
                          rank === 1
                            ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]">
                              #{rank} · {rankTitle}
                            </p>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                              {item.member.displayName}
                            </h3>
                            <p className="text-[11px] text-slate-500">
                              {item.member.departmentName || 'الدبلومة التربوية'}
                            </p>
                          </div>
                          <span className="text-lg font-mono font-bold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                            {item.displayPoints} ن
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                          <span>متوسط الاختبارات: {item.avgScorePct}%</span>
                          <span>· محاولات: {item.examCount}</span>
                          {(item.member.studyStreakDays || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold">
                              <Flame className="w-3 h-3" />
                              سلسلة {item.member.studyStreakDays} يوم
                            </span>
                          )}
                        </div>

                        {item.badges.length > 0 && (
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            الأوسمة: {item.badges.join(' · ')}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              const certCode = makeCertificateCode();
                              const issuedDate = new Date().toISOString().slice(0, 10);
                              const periodLabel =
                                rankingScope === 'weekly'
                                  ? 'أوائل الأسبوع'
                                  : rankingScope === 'monthly'
                                  ? 'أوائل الشهر'
                                  : 'الترتيب العام';
                              if (ctx.isOwner || ctx.memberRole !== 'member') {
                                void saveVerifiedCertificate({
                                  certCode,
                                  studentName: item.member.displayName,
                                  category: 'diploma',
                                  title: `${rankTitle} (${periodLabel})`,
                                  departmentOrGrade: item.member.departmentName || 'الدبلومة التربوية',
                                  scoreSummary: `${item.displayPoints} نقطة تميز · متوسط ${item.avgScorePct}%`,
                                  issuedDate,
                                  issuedBy: ctx.currentUserName || 'إدارة المنصة',
                                  createdAt: new Date().toISOString(),
                                }).catch(() => {});
                              }
                              setPrintPayload({
                                kind: 'top_student_certificate',
                                certCode,
                                studentName: item.member.displayName,
                                departmentName: item.member.departmentName || 'الدبلومة التربوية',
                                rank,
                                points: item.displayPoints,
                                avgScorePct: item.avgScorePct,
                                badgeTitle: item.badges[0] || rankTitle,
                                periodLabel,
                                issuedDate,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                            <span>شهادة تكريم</span>
                          </button>
                          {(ctx.isOwner || hasDiplomaPerm(ctx, 'competitions_manage')) && waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>تهنئة واتساب</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Remaining Ranks */}
                {rankedMembers.length > 3 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {rankedMembers.slice(3, 25).map((item, idx) => (
                      <div
                        key={item.member.uid}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-[#0D1B30]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono font-bold text-slate-500 w-6 tabular-nums">
                            #{idx + 4}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {item.member.displayName}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate">
                            · {item.member.departmentName || 'التربوي'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-[11px] text-slate-500">متوسط {item.avgScorePct}%</span>
                          <span className="font-mono font-bold text-[#9A721C] dark:text-[#D4AF37]">
                            {item.displayPoints} نقطة
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Departments League */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#C89B3C]" />
              <span>دوري التخصصات والمسارات ({deptLeague.length} تخصص)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {deptLeague.map((row, idx) => (
                <div
                  key={row.dept.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#9A721C] dark:text-[#D4AF37]">
                      المركز #{idx + 1} · {row.dept.trackName || 'تخصص'}
                    </span>
                    <span className="font-mono font-bold tabular-nums">{row.totalPoints} ن</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{row.dept.name}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {row.membersCount} دارس · متوسط التحصيل {row.avgExamPct}% · متوسط/طالب {row.avgPerMember} ن
                  </p>
                  {row.topMember && (
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      الأول في التخصص: {row.topMember.displayName} ({row.topMember.points || 0} ن)
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Live Specialization Arena */}
      {subTab === 'arena' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {liveArenas.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              لا توجد مسابقات جماعية مفتوحة حالياً — يمكن للإدارة إطلاق مسابقة جديدة من ملفات المكتبة أعلاه.
            </div>
          ) : (
            liveArenas.map((comp) => {
              const alreadyPlayed = comp.entries.some((e) => e.uid === ctx.currentUserUid);
              return (
                <div
                  key={comp.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                        {comp.courseName} · {comp.departmentName || 'مشترك'} · +{comp.rewardPoints} نقطة
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{comp.title}</h3>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {comp.questions.length} س · {Math.round(comp.durationSeconds / 60)} د
                    </span>
                  </div>

                  {comp.winnerName && (
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      الفائز المعتمد: {comp.winnerName}
                    </p>
                  )}

                  {comp.entries.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs">
                      <p className="font-bold text-slate-700 dark:text-slate-300 mb-1">
                        ترتيب المتسابقين ({comp.entries.length}):
                      </p>
                      {comp.entries.slice(0, 5).map((e, i) => (
                        <div key={e.uid} className="flex items-center justify-between tabular-nums">
                          <span>
                            {i + 1}. {e.displayName}
                          </span>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                            {e.scorePct}% ({e.durationSeconds} ث)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {comp.status !== 'completed' && !alreadyPlayed && (
                      <button
                        type="button"
                        onClick={() => {
                          setRunningComp(comp);
                          setCompAnswers({});
                          setCompSecondsLeft(comp.durationSeconds);
                          setCompStartedAt(Date.now());
                        }}
                        className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                      >
                        دخول المنافسة الآن
                      </button>
                    )}
                    {alreadyPlayed && (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        تم تسجيل مشاركتك ✓
                      </span>
                    )}
                    {canManageArena && comp.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => void handleFinalizeArenaWinner(comp)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>اعتماد الفائز ومنح الجائزة</span>
                      </button>
                    )}
                    {canManageArena && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDiplomaCompetitionById(comp.id);
                          ctx.onPatchLocalState({
                            diplomaCompetitions: ctx.competitions.filter((x) => x.id !== comp.id),
                          });
                        }}
                        className="p-2 rounded-xl border border-rose-200 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: 1v1 Student Duels */}
      {subTab === 'duels' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {duelChallenges.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              لا توجد تحديات ثنائية حالياً — اضغط «تحدَّ زميلاً 1 ضد 1» لاختبار نفسك أمام زميل في نفس المادة!
            </div>
          ) : (
            duelChallenges.map((comp) => {
              const myDone = comp.entries.some((e) => e.uid === ctx.currentUserUid);
              const canJoin =
                comp.challengerUid === ctx.currentUserUid ||
                comp.opponentUid === ctx.currentUserUid ||
                ctx.isOwner ||
                hasDiplomaPerm(ctx, 'competitions_manage');
              return (
                <div
                  key={comp.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                        تحدي 1 ضد 1 · {comp.courseName} · جائزة +{comp.rewardPoints} ن
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{comp.title}</h3>
                    </div>
                    <span className="text-xs font-bold text-slate-500">
                      {comp.status === 'completed' ? 'مكتمل' : 'مفتوح'}
                    </span>
                  </div>

                  {comp.entries.length > 0 && (
                    <div className="space-y-1 text-xs">
                      {comp.entries.map((e) => (
                        <div key={e.uid} className="flex justify-between tabular-nums">
                          <span className="font-semibold">{e.displayName}</span>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                            {e.scorePct}% ({e.durationSeconds} ث)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {comp.winnerName && (
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      الفائز في المواجهة: {comp.winnerName} (+{comp.rewardPoints} نقطة)
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {canJoin && comp.status !== 'completed' && !myDone && (
                      <button
                        type="button"
                        onClick={() => {
                          setRunningComp(comp);
                          setCompAnswers({});
                          setCompSecondsLeft(comp.durationSeconds);
                          setCompStartedAt(Date.now());
                        }}
                        className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                      >
                        ابدأ جولتك في التحدي
                      </button>
                    )}
                    {myDone && comp.status !== 'completed' && (
                      <span className="text-xs text-slate-500">بانتظار إنهاء المنافس لجولته...</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: Diploma Reward Store */}
      {subTab === 'store' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
            <div className="text-xs">
              <span className="text-slate-500">رصيد نقاطك الحالي: </span>
              <span className="text-base font-mono font-bold text-[#9A721C] dark:text-[#D4AF37] tabular-nums">
                {ctx.memberProfile?.points ?? 0} نقطة
              </span>
            </div>
            {canAdjustPoints && (
              <button
                type="button"
                onClick={() => setRewardModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إضافة مكافأة للمتجر</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ctx.rewardItems.length === 0 ? (
              <div className="md:col-span-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                لا توجد مكافآت مضافة في متجر الدبلومة التربوية بعد.
              </div>
            ) : (
              ctx.rewardItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        المتبقي: {item.stock} · التكلفة: {item.pointsCost} نقطة
                      </p>
                    </div>
                    <Gift className="w-5 h-5 text-[#C89B3C] shrink-0" />
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{item.description}</p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={redeemingId === item.id || item.stock < 1}
                      onClick={() => void handleRedeemItem(item)}
                      className="rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      {redeemingId === item.id ? 'جاري الاستبدال...' : `استبدال (${item.pointsCost} ن)`}
                    </button>
                    {canAdjustPoints && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDiplomaRewardItemById(item.id);
                          ctx.onPatchLocalState({
                            diplomaRewardItems: ctx.rewardItems.filter((x) => x.id !== item.id),
                          });
                        }}
                        className="p-2 rounded-lg border border-rose-200 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {ctx.rewardRedemptions.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                طلبات استبدال المكافآت ({ctx.rewardRedemptions.length})
              </h4>
              <div className="space-y-2 text-xs">
                {ctx.rewardRedemptions.slice(0, 20).map((red) => (
                  <div
                    key={red.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {red.displayName} — {red.itemTitle} ({red.pointsCost} نقطة)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        الحالة: {red.status === 'delivered' ? 'تم التسليم ✓' : red.status === 'rejected' ? 'مرفوض' : 'قيد التسليم'}
                      </p>
                    </div>
                    {canAdjustPoints && red.status === 'pending' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const upd = await updateDiplomaRewardRedemptionStatus({
                              redemption: red,
                              status: 'delivered',
                            });
                            ctx.onPatchLocalState({
                              diplomaRewardRedemptions: ctx.rewardRedemptions.map((x) =>
                                x.id === upd.id ? upd : x
                              ),
                            });
                          }}
                          className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 font-bold"
                        >
                          تأكيد التسليم
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Admin Manual Points & Audit History */}
      {subTab === 'points_admin' && canAdjustPoints && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAdminManualPoints}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-[#C89B3C]" />
              <span>منح أو خصم نقاط تقدير للطلاب يدوياً</span>
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">اختر الطالب / العضو</label>
              <select
                required
                value={targetMemberUid}
                onChange={(e) => setTargetMemberUid(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">اختر عضواً...</option>
                {ctx.members.map((m: DiplomaMember) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName} ({m.points || 0} ن) · {m.departmentName || ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">عدد النقاط (موجب للمنح أو سالب للخصم)</label>
              <input
                type="number"
                required
                min={-5000}
                max={5000}
                value={pointsDelta}
                onChange={(e) => setPointsDelta(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">السبب الموثق في سجل النقاط</label>
              <input
                required
                value={pointsReason}
                onChange={(e) => setPointsReason(e.target.value)}
                placeholder="مثال: تفوق متميز في المحاضرة التطبيقية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingPoints}
              className="w-full rounded-xl bg-[#0A192F] text-white py-2.5 text-xs font-bold"
            >
              {savingPoints ? 'جاري التنفيذ...' : 'اعتماد وتحديث الرصيد وإخطار الطالب'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#C89B3C]" />
              <span>سجل حركات النقاط والمكافآت ({ctx.pointLogs.length})</span>
            </h3>
            {ctx.pointLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">لا توجد حركات نقاط مسجلة بعد.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
                {ctx.pointLogs.slice(0, 40).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {log.targetName} — {log.reason}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        بواسطة: {log.actorName} · {log.createdAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        log.deltaPoints >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600'
                      }`}
                    >
                      {log.deltaPoints >= 0 ? `+${log.deltaPoints}` : log.deltaPoints} ن
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Live Arena Builder Modal */}
      {arenaModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleLaunchLiveArena}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إطلاق مسابقة جماعية للقسم من ملفات المادة
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">عنوان المسابقة</label>
              <input
                required
                value={arenaTitle}
                onChange={(e) => setArenaTitle(e.target.value)}
                placeholder="مثال: بطولة علم النفس التربوي — الجولة الأسبوعية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">التخصص (اختياري)</label>
                <select
                  value={arenaDeptId}
                  onChange={(e) => setArenaDeptId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">كل الأقسام المسموحة</option>
                  {ctx.departments.filter((d) => !d.isShared).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المادة</label>
                <select
                  value={arenaCourseId || accessibleCourses[0]?.id || ''}
                  onChange={(e) => {
                    setArenaCourseId(e.target.value);
                    setArenaSourceIds([]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {arenaCourseSources.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 max-h-32 overflow-y-auto">
                <p className="text-[11px] font-bold">اختر كتب/ملفات المادة لبناء الأسئلة منها:</p>
                {arenaCourseSources.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={arenaSourceIds.includes(s.id)}
                      onChange={(e) =>
                        setArenaSourceIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                        )
                      }
                    />
                    <span className="truncate">{s.title}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">الأسئلة</label>
                <input
                  type="number"
                  min={3}
                  max={25}
                  value={arenaQCount}
                  onChange={(e) => setArenaQCount(Number(e.target.value) || 8)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">الزمن (د)</label>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={arenaDurationMin}
                  onChange={(e) => setArenaDurationMin(Number(e.target.value) || 10)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">جائزة الفائز</label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={arenaRewardPts}
                  onChange={(e) => setArenaRewardPts(Number(e.target.value) || 40)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArenaModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={creatingComp}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{creatingComp ? 'جاري التجهيز...' : 'إطلاق المسابقة وإشعار القسم'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1v1 Duel Builder Modal */}
      {duelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleLaunchDuel}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Swords className="w-4 h-4 text-[#C89B3C]" />
              <span>إنشاء تحدي مباشر 1 ضد 1</span>
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">اختر الزميل المنافس</label>
              <select
                required
                value={duelOpponentUid}
                onChange={(e) => setDuelOpponentUid(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">اختر زميلاً من الدبلومة...</option>
                {ctx.members
                  .filter((m) => m.uid !== ctx.currentUserUid && m.active !== false)
                  .map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.departmentName || 'تربوي'})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">المادة الدراسية</label>
              <select
                value={duelCourseId || accessibleCourses[0]?.id || ''}
                onChange={(e) => setDuelCourseId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                {accessibleCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">عدد الأسئلة</label>
                <input
                  type="number"
                  min={3}
                  max={15}
                  value={duelQCount}
                  onChange={(e) => setDuelQCount(Number(e.target.value) || 5)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نقاط الجائزة</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={duelRewardPts}
                  onChange={(e) => setDuelRewardPts(Number(e.target.value) || 25)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDuelModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={creatingComp}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                {creatingComp ? 'جاري التجهيز...' : 'إرسال التحدي'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Reward Modal */}
      {rewardModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRewardItem}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إضافة مكافأة لمتجر الدبلومة
            </h3>
            <input
              required
              value={rwTitle}
              onChange={(e) => setRwTitle(e.target.value)}
              placeholder="اسم المكافأة (مثال: ملخص مراجعة ليلة الامتحان الذهبي)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={rwDesc}
              onChange={(e) => setRwDesc(e.target.value)}
              placeholder="وصف مختصر للمكافأة"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">النقاط</label>
                <input
                  type="number"
                  min={5}
                  value={rwCost}
                  onChange={(e) => setRwCost(Number(e.target.value) || 50)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">الكمية</label>
                <input
                  type="number"
                  min={1}
                  value={rwStock}
                  onChange={(e) => setRwStock(Number(e.target.value) || 10)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">الفئة</label>
                <select
                  value={rwCat}
                  onChange={(e) => setRwCat(e.target.value as DiplomaRewardItem['category'])}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                >
                  <option value="certificate">شهادة</option>
                  <option value="booklet">ملزمة</option>
                  <option value="privilege">امتياز</option>
                  <option value="gift">هدية</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRewardModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ المكافأة
              </button>
            </div>
          </form>
        </div>
      )}

      <DiplomaPrintTemplates payload={printPayload} onClose={() => setPrintPayload(null)} />
    </div>
  );
};
