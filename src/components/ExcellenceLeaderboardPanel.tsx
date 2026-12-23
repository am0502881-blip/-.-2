import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  FileArchive,
  Flame,
  Gift,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import JSZip from 'jszip';
import { toPng } from 'html-to-image';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getShareableAppOrigin } from '../lib/clipboard';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { QrCodeSvg } from './QrCodeSvg';
import type {
  Group,
  GroupLeaderboardEntry,
  PointReward,
  PointRewardReason,
  RewardRedemption,
  RewardStoreCategory,
  RewardStoreItem,
  Student,
  StudentAchievementState,
  StudentRewardSummaryItem,
} from '../types';
import {
  deleteRewardStoreItem,
  grantExcellencePoints,
  grantGroupExcellencePoints,
  makeId,
  requestRewardRedemption,
  resolveRewardRedemption,
  revokePointReward,
  saveRewardStoreItem,
  saveVerifiedCertificate,
  syncAllGroupLeaderboards,
} from '../services/platformService';

interface ExcellenceLeaderboardPanelProps {
  mode: 'teacher' | 'student';
  groups: Group[];
  students?: Student[];
  achievementsList?: StudentAchievementState[];
  pointRewards?: PointReward[];
  groupLeaderboard: GroupLeaderboardEntry[];
  rewardStoreItems?: RewardStoreItem[];
  rewardRedemptions?: RewardRedemption[];
  studentId?: string;
  studentName?: string;
  studentUid?: string;
  studentPoints?: number;
  studentGroupIds?: string[];
  studentRecentRewards?: StudentRewardSummaryItem[];
  hideRankingFromStudents?: boolean;
  onRefresh?: () => Promise<void>;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

const REASON_PRESETS: Array<{
  reason: PointRewardReason;
  label: string;
  defaultLabel: string;
  defaultPoints: number;
}> = [
  {
    reason: 'early_attendance',
    label: 'حضور مبكر',
    defaultLabel: 'مكافأة الحضور المبكر والانضباط',
    defaultPoints: 10,
  },
  {
    reason: 'full_exam_score',
    label: 'درجة كاملة',
    defaultLabel: 'الحصول على الدرجة الكاملة في الامتحان',
    defaultPoints: 25,
  },
  {
    reason: 'homework_excellence',
    label: 'واجب متميز',
    defaultLabel: 'التميز في أداء الواجب المنزلي',
    defaultPoints: 15,
  },
  {
    reason: 'participation',
    label: 'مشاركة وتفاعل',
    defaultLabel: 'مشاركة فعالة وتميز داخل الحصة',
    defaultPoints: 10,
  },
  {
    reason: 'custom',
    label: 'مكافأة مخصصة',
    defaultLabel: 'مكافأة تميز خاصة من الأستاذ',
    defaultPoints: 20,
  },
];

const REASON_LABELS: Record<PointRewardReason, string> = {
  early_attendance: 'حضور مبكر',
  full_exam_score: 'درجة كاملة',
  homework_excellence: 'واجب متميز',
  participation: 'مشاركة وتفاعل',
  custom: 'مكافأة خاصة',
};

const CERT_PREFIX = 'شهادة تقدير موثقة';

const CERT_TEMPLATES: Array<{ title: string; detail: string; points: number }> = [
  {
    title: 'شهادة تفوق علمي وتميز',
    detail: 'لتفوقه العلمي الملحوظ وحصوله على أعلى الدرجات في الاختبارات',
    points: 30,
  },
  {
    title: 'وسام الانضباط والالتزام',
    detail: 'لانتظامه في الحضور المبكر والتزامه بأداء كافة الواجبات',
    points: 20,
  },
  {
    title: 'بطل التحسن السريع',
    detail: 'لتقدمه المستمر وإتقانه المهارات العلاجية والتدريبات الذكية',
    points: 25,
  },
  {
    title: 'نجم الشهر المثالي',
    detail: 'تقديراً لأخلاقه الرفيعة وتفاعله الإيجابي المتميز داخل الحصص',
    points: 35,
  },
];

interface ParsedCertificate {
  id: string;
  studentId: string;
  studentName: string;
  grade: string;
  parentPhone?: string;
  title: string;
  detail: string;
  points: number;
  issuedAt: string;
  verifyCode: string;
}

function parseCertificateFromRewardLabel(label: string): { isCert: boolean; title: string; detail: string } {
  if (!label || !label.startsWith(CERT_PREFIX)) {
    return { isCert: false, title: '', detail: '' };
  }
  const parts = label.split('|').map((s) => s.trim());
  return {
    isCert: true,
    title: parts[1] || 'شهادة تقدير وتميز',
    detail: parts[2] || 'تقديراً للتفوق العلمي والالتزام المتميز',
  };
}

export const ExcellenceLeaderboardPanel: React.FC<ExcellenceLeaderboardPanelProps> = ({
  mode,
  groups,
  students = [],
  achievementsList = [],
  pointRewards = [],
  groupLeaderboard,
  rewardStoreItems = [],
  rewardRedemptions = [],
  studentId = '',
  studentName = '',
  studentUid = '',
  studentPoints = 0,
  studentGroupIds = [],
  studentRecentRewards = [],
  hideRankingFromStudents = false,
  onRefresh,
  notify,
}) => {
  const [panelView, setPanelView] = useState<'leaderboard' | 'store'>('leaderboard');
  const [sortBy, setSortBy] = useState<'average' | 'total'>('average');
  const [syncing, setSyncing] = useState(false);

  // Store catalog form state (Teacher)
  const [itemTitle, setItemTitle] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCost, setItemCost] = useState(50);
  const [itemStock, setItemStock] = useState(10);
  const [itemCat, setItemCat] = useState<RewardStoreCategory>('certificate');
  const [savingItem, setSavingItem] = useState(false);
  const [busyRedeemId, setBusyRedeemId] = useState<string | null>(null);

  // Teacher Reward Studio State
  const activeStudents = useMemo(() => students.filter((s) => !s.isArchived), [students]);
  const activeGroups = useMemo(() => groups.filter((g) => g.status === 'active'), [groups]);

  const [targetType, setTargetType] = useState<'student' | 'group'>('student');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [studentFilter, setStudentFilter] = useState('');
  const [reason, setReason] = useState<PointRewardReason>('early_attendance');
  const [points, setPoints] = useState<number>(10);
  const [reasonLabel, setReasonLabel] = useState<string>('مكافأة الحضور المبكر والانضباط');
  const [notes, setNotes] = useState<string>('');
  const [awarding, setAwarding] = useState(false);
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Digital QR Certificates & Honor Wall State
  const [certStudentId, setCertStudentId] = useState<string>('');
  const [certTitle, setCertTitle] = useState<string>(CERT_TEMPLATES[0].title);
  const [certDetail, setCertDetail] = useState<string>(CERT_TEMPLATES[0].detail);
  const [certPoints, setCertPoints] = useState<number>(CERT_TEMPLATES[0].points);
  const [issuingCert, setIssuingCert] = useState(false);
  const [previewCert, setPreviewCert] = useState<ParsedCertificate | null>(null);
  const [downloadingCertPng, setDownloadingCertPng] = useState(false);
  const certCanvasRef = useRef<HTMLDivElement | null>(null);

  // Batch Top-Students ZIP Export State
  const [batchGroupId, setBatchGroupId] = useState<string>('all');
  const [batchTopCount, setBatchTopCount] = useState<3 | 5 | 10>(5);
  const [batchCertTitle, setBatchCertTitle] = useState<string>('شهادة تفوق وتميز — أوائل المنصة');
  const [exportingZip, setExportingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchRenderCert, setBatchRenderCert] = useState<
    (ParsedCertificate & { rank: number; groupLabel: string }) | null
  >(null);
  const batchCertCanvasRef = useRef<HTMLDivElement | null>(null);

  const effectiveStudentId = selectedStudentId || activeStudents[0]?.id || '';
  const effectiveCertStudentId = certStudentId || activeStudents[0]?.id || '';
  const effectiveGroupId = selectedGroupId || activeGroups[0]?.id || '';

  const pointsByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of achievementsList) {
      map.set(a.studentId, Number(a.points) || 0);
    }
    return map;
  }, [achievementsList]);

  // Fallback computed leaderboard if collection hasn't been synced yet in teacher view
  const computedFallback = useMemo<GroupLeaderboardEntry[]>(() => {
    if (groupLeaderboard.length > 0) return groupLeaderboard;
    if (mode !== 'teacher') return [];
    const now = new Date().toISOString();
    return activeGroups.map((g) => {
      const gStus = activeStudents.filter((s) => s.groupIds.includes(g.id));
      const gIds = new Set(gStus.map((s) => s.id));
      const totalPoints = gStus.reduce((acc, s) => acc + (pointsByStudent.get(s.id) || 0), 0);
      const studentCount = gStus.length;
      return {
        groupId: g.id,
        groupName: g.name,
        stage: g.stage,
        grade: g.grade,
        subject: g.subject,
        color: g.color || '#0A192F',
        studentCount,
        totalPoints,
        averagePoints: studentCount > 0 ? Math.round(totalPoints / studentCount) : 0,
        earlyAttendanceCount: pointRewards.filter(
          (r) => r.reason === 'early_attendance' && (r.groupId === g.id || gIds.has(r.studentId))
        ).length,
        fullScoreCount: pointRewards.filter(
          (r) => r.reason === 'full_exam_score' && (r.groupId === g.id || gIds.has(r.studentId))
        ).length,
        updatedAt: now,
      };
    });
  }, [groupLeaderboard, mode, activeGroups, activeStudents, pointsByStudent, pointRewards]);

  const sortedLeaderboard = useMemo(() => {
    const list = [...computedFallback];
    return list.sort((a, b) => {
      if (sortBy === 'average') {
        return b.averagePoints - a.averagePoints || b.totalPoints - a.totalPoints;
      }
      return b.totalPoints - a.totalPoints || b.averagePoints - a.averagePoints;
    });
  }, [computedFallback, sortBy]);

  const topMetricMax = useMemo(() => {
    if (sortedLeaderboard.length === 0) return 1;
    return Math.max(
      1,
      ...sortedLeaderboard.map((e) => (sortBy === 'average' ? e.averagePoints : e.totalPoints))
    );
  }, [sortedLeaderboard, sortBy]);

  const topStudentsHonorRoll = useMemo(() => {
    if (mode !== 'teacher') return [];
    return activeStudents
      .map((s) => ({
        student: s,
        points: pointsByStudent.get(s.id) || 0,
        groupNames: groups
          .filter((g) => s.groupIds.includes(g.id))
          .map((g) => g.name)
          .join(' · '),
      }))
      .sort((a, b) => b.points - a.points)
      .slice(0, 10);
  }, [mode, activeStudents, pointsByStudent, groups]);

  const batchTopWinners = useMemo(() => {
    if (mode !== 'teacher') return [];
    const pool =
      batchGroupId === 'all'
        ? activeStudents
        : activeStudents.filter((s) => s.groupIds.includes(batchGroupId));
    const selectedGroupName =
      batchGroupId === 'all'
        ? 'جميع المجموعات'
        : groups.find((g) => g.id === batchGroupId)?.name || 'المجموعة';
    return pool
      .map((s) => ({
        student: s,
        points: pointsByStudent.get(s.id) || 0,
        groupLabel:
          batchGroupId === 'all'
            ? groups
                .filter((g) => s.groupIds.includes(g.id))
                .map((g) => g.name)
                .join(' · ') || s.grade
            : selectedGroupName,
      }))
      .sort((a, b) => b.points - a.points)
      .slice(0, batchTopCount)
      .map((row, idx) => ({ ...row, rank: idx + 1 }));
  }, [mode, activeStudents, batchGroupId, batchTopCount, groups, pointsByStudent]);

  const filteredStudentsForSelect = useMemo(() => {
    const q = studentFilter.trim().toLowerCase();
    if (!q) return activeStudents;
    return activeStudents.filter(
      (s) => s.fullName.toLowerCase().includes(q) || s.grade.toLowerCase().includes(q)
    );
  }, [activeStudents, studentFilter]);

  const sortedRewards = useMemo(
    () => [...pointRewards].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 25),
    [pointRewards]
  );

  const issuedCertificates = useMemo<ParsedCertificate[]>(() => {
    if (mode === 'teacher') {
      return pointRewards
        .filter((r) => r.reasonLabel?.startsWith(CERT_PREFIX))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => {
          const parsed = parseCertificateFromRewardLabel(r.reasonLabel);
          const stu = students.find((s) => s.id === r.studentId);
          return {
            id: r.id,
            studentId: r.studentId,
            studentName: r.studentName || stu?.fullName || 'طالب متميز',
            grade: stu?.grade || r.groupName || '',
            parentPhone: stu?.parentPhone,
            title: parsed.title,
            detail: parsed.detail,
            points: r.points,
            issuedAt: r.createdAt.slice(0, 10),
            verifyCode: r.id.slice(-8).toUpperCase(),
          };
        });
    }
    return studentRecentRewards
      .filter((r) => r.reasonLabel?.startsWith(CERT_PREFIX))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => {
        const parsed = parseCertificateFromRewardLabel(r.reasonLabel);
        return {
          id: r.id,
          studentId,
          studentName: studentName || 'طالب متميز',
          grade: '',
          title: parsed.title,
          detail: parsed.detail,
          points: r.points,
          issuedAt: r.createdAt.slice(0, 10),
          verifyCode: r.id.slice(-8).toUpperCase(),
        };
      });
  }, [mode, pointRewards, students, studentRecentRewards, studentId, studentName]);

  const runFreshLeaderboardSync = async () => {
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

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await runFreshLeaderboardSync();
      notify?.('success', 'تم تحديث وحساب لوحة الصدارة بين المجموعات بنجاح.');
      await onRefresh?.();
    } catch {
      notify?.('error', 'تعذر تحديث لوحة الصدارة.');
    } finally {
      setSyncing(false);
    }
  };

  const selectPreset = (preset: (typeof REASON_PRESETS)[number]) => {
    setReason(preset.reason);
    setPoints(preset.defaultPoints);
    setReasonLabel(preset.defaultLabel);
  };

  const handleAwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (points <= 0) {
      notify?.('error', 'يرجى إدخال عدد نقاط صحيح أكبر من الصفر.');
      return;
    }
    setAwarding(true);
    try {
      if (targetType === 'student') {
        const stu = activeStudents.find((s) => s.id === effectiveStudentId);
        if (!stu) {
          notify?.('error', 'يرجى اختيار الطالب أولاً.');
          return;
        }
        const primaryGroup = groups.find((g) => stu.groupIds.includes(g.id));
        await grantExcellencePoints({
          studentId: stu.id,
          studentName: stu.fullName,
          groupId: primaryGroup?.id,
          groupName: primaryGroup?.name,
          points,
          reason,
          reasonLabel: reasonLabel.trim() || REASON_LABELS[reason],
          notes,
        });
        notify?.('success', `تم منح +${points} نقطة تميز للطالب ${stu.fullName}.`);
      } else {
        const grp = activeGroups.find((g) => g.id === effectiveGroupId);
        if (!grp) {
          notify?.('error', 'يرجى اختيار المجموعة أولاً.');
          return;
        }
        const gStudents = activeStudents.filter((s) => s.groupIds.includes(grp.id));
        if (gStudents.length === 0) {
          notify?.('error', 'لا يوجد طلاب نشطون في هذه المجموعة.');
          return;
        }
        const count = await grantGroupExcellencePoints({
          group: grp,
          studentsInGroup: gStudents,
          points,
          reason,
          reasonLabel: reasonLabel.trim() || `${REASON_LABELS[reason]} — ${grp.name}`,
          notes,
        });
        notify?.('success', `تم منح +${points} نقطة تميز لـ ${count} طالب في مجموعة "${grp.name}".`);
      }
      setNotes('');
      await runFreshLeaderboardSync();
      await onRefresh?.();
    } catch {
      notify?.('error', 'حدث خطأ أثناء منح نقاط التميز.');
    } finally {
      setAwarding(false);
    }
  };

  const handleQuickStudentBonus = async (
    stu: Student,
    presetReason: PointRewardReason,
    pts: number,
    label: string
  ) => {
    setQuickBusyId(`${stu.id}_${presetReason}`);
    try {
      const primaryGroup = groups.find((g) => stu.groupIds.includes(g.id));
      await grantExcellencePoints({
        studentId: stu.id,
        studentName: stu.fullName,
        groupId: primaryGroup?.id,
        groupName: primaryGroup?.name,
        points: pts,
        reason: presetReason,
        reasonLabel: label,
      });
      await runFreshLeaderboardSync();
      notify?.('success', `تم منح +${pts} نقطة للطالب ${stu.fullName}.`);
      await onRefresh?.();
    } catch {
      notify?.('error', 'تعذر منح النقاط.');
    } finally {
      setQuickBusyId(null);
    }
  };

  const handleRevoke = async (reward: PointReward) => {
    setRevokingId(reward.id);
    try {
      await revokePointReward(reward);
      await runFreshLeaderboardSync();
      notify?.('info', `تم التراجع عن مكافأة (${reward.points} نقطة) للطالب ${reward.studentName}.`);
      await onRefresh?.();
    } catch {
      notify?.('error', 'تعذر سحب المكافأة.');
    } finally {
      setRevokingId(null);
    }
  };

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = activeStudents.find((s) => s.id === effectiveCertStudentId);
    if (!stu) {
      notify?.('error', 'يرجى اختيار الطالب المراد تكريمه.');
      return;
    }
    if (!certTitle.trim()) {
      notify?.('error', 'يرجى إدخال عنوان الشهادة.');
      return;
    }
    setIssuingCert(true);
    try {
      const primaryGroup = groups.find((g) => stu.groupIds.includes(g.id));
      const cleanTitle = certTitle.trim().replace(/\|/g, '—');
      const cleanDetail = (certDetail.trim() || 'تقديراً لتفوقه العلمي والتزامه').replace(/\|/g, '—');
      const composedLabel = `${CERT_PREFIX} | ${cleanTitle} | ${cleanDetail}`;
      const res = await grantExcellencePoints({
        studentId: stu.id,
        studentName: stu.fullName,
        groupId: primaryGroup?.id,
        groupName: primaryGroup?.name,
        points: Math.max(5, Number(certPoints) || 25),
        reason: 'custom',
        reasonLabel: composedLabel,
        sourceId: `cert_${makeId('qr')}`,
        notes: 'شهادة تقدير رقمية موثقة برمز QR',
      });
      await runFreshLeaderboardSync();
      void saveVerifiedCertificate({
        certCode: res.reward.id,
        studentName: stu.fullName,
        category: 'center',
        title: cleanTitle,
        departmentOrGrade: stu.grade,
        scoreSummary: `+${res.reward.points} نقطة تميز`,
        issuedDate: res.reward.createdAt.slice(0, 10),
        issuedBy: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
        createdAt: res.reward.createdAt,
      }).catch(() => {});
      setPreviewCert({
        id: res.reward.id,
        studentId: stu.id,
        studentName: stu.fullName,
        grade: stu.grade,
        parentPhone: stu.parentPhone,
        title: cleanTitle,
        detail: cleanDetail,
        points: res.reward.points,
        issuedAt: res.reward.createdAt.slice(0, 10),
        verifyCode: res.reward.id,
      });
      notify?.('success', `تم إصدار شهادة "${cleanTitle}" للطالب ${stu.fullName} وحفظها بحائط الشرف.`);
      await onRefresh?.();
    } catch {
      notify?.('error', 'تعذر إصدار الشهادة الرقمية.');
    } finally {
      setIssuingCert(false);
    }
  };

  const handleDownloadCertificatePng = async () => {
    if (!certCanvasRef.current || !previewCert) return;
    setDownloadingCertPng(true);
    try {
      const dataUrl = await toPng(certCanvasRef.current, { pixelRatio: 2, cacheBust: true });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `شهادة_${previewCert.studentName.replace(/\s+/g, '_')}.png`;
      a.click();
      notify?.('success', 'تم تحميل الشهادة بصيغة صورة عالية الجودة!');
    } catch {
      notify?.('error', 'تعذر تحميل صورة الشهادة.');
    } finally {
      setDownloadingCertPng(false);
    }
  };

  const handleExportBatchCertificatesZip = async () => {
    if (batchTopWinners.length === 0) {
      notify?.('error', 'لا يوجد طلاب في النطاق المختار لإصدار الشهادات.');
      return;
    }
    setExportingZip(true);
    setZipProgress({ current: 0, total: batchTopWinners.length });
    try {
      const zip = new JSZip();
      const issuedDate = new Date().toISOString().slice(0, 10);
      const createdAt = new Date().toISOString();
      const titleText = batchCertTitle.trim() || 'شهادة تفوق وتميز — أوائل المنصة';

      for (let i = 0; i < batchTopWinners.length; i++) {
        const winner = batchTopWinners[i];
        setZipProgress({ current: i + 1, total: batchTopWinners.length });
        const certCode = makeId('cert');
        const certPayload: ParsedCertificate & { rank: number; groupLabel: string } = {
          id: certCode,
          studentId: winner.student.id,
          studentName: winner.student.fullName,
          grade: winner.student.grade,
          parentPhone: winner.student.parentPhone,
          title: titleText,
          detail: `لحصوله على المركز #${winner.rank} بين الأوائل (${winner.groupLabel}) برصيد ${winner.points} نقطة تميز`,
          points: winner.points,
          issuedAt: issuedDate,
          verifyCode: certCode.slice(-8).toUpperCase(),
          rank: winner.rank,
          groupLabel: winner.groupLabel,
        };

        void saveVerifiedCertificate({
          certCode,
          studentName: winner.student.fullName,
          category: 'center',
          title: titleText,
          departmentOrGrade: `${winner.student.grade} — المركز #${winner.rank}`,
          scoreSummary: `${winner.points} نقطة تميز`,
          issuedDate,
          issuedBy: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
          createdAt,
        }).catch(() => {});

        setBatchRenderCert(certPayload);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 75)))
        );

        if (batchCertCanvasRef.current) {
          const dataUrl = await toPng(batchCertCanvasRef.current, { pixelRatio: 2, cacheBust: true });
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            const safeName = winner.student.fullName.replace(/[\\/:*?"<>|\s]+/g, '_');
            zip.file(`${String(winner.rank).padStart(2, '0')}_${safeName}.png`, base64, {
              base64: true,
            });
          }
        }
      }

      const groupSlug =
        batchGroupId === 'all'
          ? 'جميع_المجموعات'
          : (groups.find((g) => g.id === batchGroupId)?.name || 'المجموعة').replace(
              /[\\/:*?"<>|\s]+/g,
              '_'
            );
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `شهادات_الأوائل_${groupSlug}_Top${batchTopWinners.length}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      notify?.(
        'success',
        `تم تجهيز وتنزيل ملف ZIP يضم ${batchTopWinners.length} شهادة موثقة بـ QR بنجاح!`
      );
    } catch {
      notify?.('error', 'حدث خطأ أثناء تصدير حزمة الشهادات المضغوطة.');
    } finally {
      setBatchRenderCert(null);
      setZipProgress(null);
      setExportingZip(false);
    }
  };

  const leaderEntry = sortedLeaderboard[0];
  const studentOwnEntry = useMemo(
    () => sortedLeaderboard.find((e) => studentGroupIds.includes(e.groupId)),
    [sortedLeaderboard, studentGroupIds]
  );
  const studentOwnRank = useMemo(
    () => sortedLeaderboard.findIndex((e) => studentGroupIds.includes(e.groupId)) + 1,
    [sortedLeaderboard, studentGroupIds]
  );

  return (
    <div className="space-y-6">
      {/* Section 1: Fair Group Competition Leaderboard */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Trophy className="w-5 h-5 text-[#C89B3C]" />
              <span>لوحة صدارة المنافسة الشريفة بين المجموعات</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تعتمد الترتيب العادل بمتوسط النقاط لكل طالب لضمان تكافؤ الفرص بين المجموعات الكبيرة والصغيرة
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs">
              <button
                type="button"
                onClick={() => setSortBy('average')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  sortBy === 'average'
                    ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                المتوسط العادل
              </button>
              <button
                type="button"
                onClick={() => setSortBy('total')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  sortBy === 'total'
                    ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                إجمالي النقاط
              </button>
            </div>

            {mode === 'teacher' && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleManualSync}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:border-[#C89B3C] disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#C89B3C] ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'جاري الحساب...' : 'تحديث الصدارة'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Privacy check if teacher hid rankings from students */}
        {mode === 'student' && hideRankingFromStudents ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-5 text-center text-xs text-slate-500">
            تم إخفاء لوحة صدارة المنافسة الجماعية مؤقتاً حسب إعدادات الأستاذ — يمكنك متابعة رصيدك ومكافآتك الخاصة بالأسفل.
          </div>
        ) : sortedLeaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-400">
            لم تُسجل نقاط تميز للمجموعات بعد — ابدأ بمنح نقاط الحضور المبكر والدرجات الكاملة لتشتعل المنافسة!
          </div>
        ) : (
          <>
            {/* Motivating Callout for Student Mode */}
            {mode === 'student' && studentOwnEntry && leaderEntry && (
              <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/50 dark:bg-amber-950/15 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                  <Flame className="w-4 h-4 text-[#C89B3C] shrink-0" />
                  <span>
                    ترتيب مجموعتك (<strong>{studentOwnEntry.groupName}</strong>) حالياً:{' '}
                    <strong className="text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                      المركز #{studentOwnRank}
                    </strong>{' '}
                    بمتوسط{' '}
                    <strong className="tabular-nums">{studentOwnEntry.averagePoints} نقطة</strong> للطالب
                  </span>
                </div>
                {studentOwnRank > 1 ? (
                  <span className="font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                    المتبقي للصدارة: {Math.max(1, leaderEntry.averagePoints - studentOwnEntry.averagePoints)} نقطة في المتوسط
                  </span>
                ) : (
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    مجموعتكم تتصدر المركز الأول حالياً
                  </span>
                )}
              </div>
            )}

            {/* Top 3 Podium Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sortedLeaderboard.slice(0, 3).map((entry, idx) => {
                const isMine = studentGroupIds.includes(entry.groupId);
                const rankBorder =
                  idx === 0
                    ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                    : idx === 1
                    ? 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50'
                    : 'border-amber-200 dark:border-amber-900/40 bg-amber-50/30 dark:bg-amber-950/10';
                return (
                  <div
                    key={entry.groupId}
                    className={`rounded-2xl border p-4 space-y-3 transition-colors ${rankBorder} ${
                      isMine && idx !== 0 ? 'ring-2 ring-[#C89B3C]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-sm tabular-nums shrink-0 ${
                            idx === 0
                              ? 'bg-[#C89B3C] text-[#0A192F]'
                              : idx === 1
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                              : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-display font-bold truncate">
                            {entry.groupName}
                          </h4>
                          <p
                            className={`text-[11px] truncate ${
                              idx === 0 ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {entry.grade} · {entry.subject}
                          </p>
                        </div>
                      </div>
                      {isMine && (
                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            idx === 0 ? 'text-[#D4AF37]' : 'text-[#C89B3C]'
                          }`}
                        >
                          ★ مجموعتك
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                      <div>
                        <span
                          className={`text-[11px] block ${
                            idx === 0 ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          متوسط النقاط
                        </span>
                        <strong
                          className={`text-lg font-display tabular-nums ${
                            idx === 0 ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {entry.averagePoints}
                        </strong>
                      </div>
                      <div>
                        <span
                          className={`text-[11px] block ${
                            idx === 0 ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          الإجمالي · الطلاب
                        </span>
                        <strong className="text-sm font-bold tabular-nums">
                          {entry.totalPoints} · {entry.studentCount} طالب
                        </strong>
                      </div>
                    </div>

                    <div
                      className={`pt-2 border-t text-[11px] flex items-center justify-between tabular-nums ${
                        idx === 0
                          ? 'border-white/15 text-slate-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span>حضور مبكر: {entry.earlyAttendanceCount}</span>
                      <span>درجات كاملة: {entry.fullScoreCount}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Full Standings List */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
              {sortedLeaderboard.map((entry, idx) => {
                const isMine = studentGroupIds.includes(entry.groupId);
                const val = sortBy === 'average' ? entry.averagePoints : entry.totalPoints;
                const pct = Math.round((val / topMetricMax) * 100);
                return (
                  <div
                    key={entry.groupId}
                    className={`py-3 px-2 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      isMine ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 sm:w-1/3">
                      <span className="w-7 text-center font-display font-bold tabular-nums text-slate-500">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {entry.groupName}{' '}
                          {isMine && (
                            <span className="text-[#C89B3C] font-semibold">· مجموعتك</span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.grade} · {entry.studentCount} طلاب · حضور مبكر {entry.earlyAttendanceCount} · درجات كاملة {entry.fullScoreCount}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 flex items-center gap-3">
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            idx === 0 ? 'bg-[#C89B3C]' : 'bg-[#0A192F] dark:bg-blue-500'
                          }`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <div className="w-36 text-left tabular-nums shrink-0">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {entry.averagePoints} نقطة/طالب
                        </span>
                        <span className="block text-[11px] text-slate-400">
                          إجمالي: {entry.totalPoints}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Student Mode: Personal Teacher-Granted Rewards History + Verified QR Certificates */}
      {mode === 'student' && (
        <div className="space-y-6">
          {issuedCertificates.length > 0 && (
            <div className="rounded-2xl border border-[#C89B3C]/50 bg-gradient-to-br from-[#0A192F]/[0.03] to-[#C89B3C]/[0.08] dark:from-[#0D1B30] dark:to-[#13294B]/80 p-6 space-y-4">
              <h3 className="text-base font-display font-bold flex items-center gap-2 text-[#0A192F] dark:text-[#D4AF37]">
                <ShieldCheck className="w-5 h-5 text-[#C89B3C]" />
                <span>شهادات التقدير الموثقة بـ QR ({issuedCertificates.length})</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {issuedCertificates.map((cert) => (
                  <div
                    key={cert.id}
                    className="p-4 rounded-xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-sm text-[#0A192F] dark:text-white truncate">{cert.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{cert.detail}</p>
                      <p className="text-[10px] font-mono text-[#C89B3C] mt-1">
                        كود التحقق: {cert.verifyCode} · {cert.issuedAt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewCert(cert)}
                      className="shrink-0 px-3 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black inline-flex items-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>عرض وتحميل</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#C89B3C]" />
              <span>سجل مكافآت نقاط التميز من الأستاذ ({studentRecentRewards.length})</span>
            </h3>
            {studentRecentRewards.length === 0 ? (
              <p className="text-xs text-slate-400">
                احرص على الحضور المبكر للحصص وتحقيق الدرجات الكاملة في الامتحانات والواجبات لتحصل على نقاط تميز إضافية ترفع ترتيب مجموعتك!
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {studentRecentRewards.map((rw) => {
                  const certParsed = parseCertificateFromRewardLabel(rw.reasonLabel);
                  return (
                    <div key={rw.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {certParsed.isCert ? `${certParsed.title} — ${certParsed.detail}` : rw.reasonLabel}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {certParsed.isCert ? 'شهادة تقدير موثقة' : REASON_LABELS[rw.reason] || 'مكافأة'} ·{' '}
                          <span className="font-mono">{rw.createdAt.slice(0, 10)}</span>
                        </p>
                      </div>
                      <span className="font-display font-bold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                        +{rw.points} نقطة
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Teacher Mode: Quick Reward Studio + Top Honor Roll + Rewards Ledger */}
      {mode === 'teacher' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Quick Reward Studio */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <div>
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                <span>منح نقاط التميز والمكافآت</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                كافئ طالباً أو مجموعة كاملة فوراً مع تحديث ترتيب المنافسة تلقائياً
              </p>
            </div>

            <form onSubmit={handleAwardSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setTargetType('student')}
                  className={`py-2 rounded-lg font-bold ${
                    targetType === 'student'
                      ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  مكافأة طالب محدد
                </button>
                <button
                  type="button"
                  onClick={() => setTargetType('group')}
                  className={`py-2 rounded-lg font-bold ${
                    targetType === 'group'
                      ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  مكافأة مجموعة كاملة
                </button>
              </div>

              {targetType === 'student' ? (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      value={studentFilter}
                      onChange={(e) => setStudentFilter(e.target.value)}
                      placeholder="ابحث عن اسم الطالب..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-2 text-xs"
                    />
                  </div>
                  <select
                    value={effectiveStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {filteredStudentsForSelect.length === 0 ? (
                      <option value="">لا يوجد طلاب مطابقون</option>
                    ) : (
                      filteredStudentsForSelect.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} — {s.grade} ({pointsByStudent.get(s.id) || 0} نقطة)
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1">المجموعة المستهدفة</label>
                  <select
                    value={effectiveGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {activeGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({activeStudents.filter((s) => s.groupIds.includes(g.id)).length} طلاب)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1.5">سبب المكافأة</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {REASON_PRESETS.map((preset) => (
                    <button
                      key={preset.reason}
                      type="button"
                      onClick={() => selectPreset(preset)}
                      className={`px-2.5 py-2 rounded-lg border text-right font-semibold transition-colors ${
                        reason === preset.reason
                          ? 'border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#D4AF37]'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="block truncate">{preset.label}</span>
                      <span className="text-[11px] text-[#C89B3C] tabular-nums">+{preset.defaultPoints}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">النقاط</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={points}
                    onChange={(e) => setPoints(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold tabular-nums"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">وصف المكافأة للطالب</label>
                  <input
                    type="text"
                    value={reasonLabel}
                    onChange={(e) => setReasonLabel(e.target.value)}
                    placeholder="مثال: حضور مبكر والتزام ممتاز"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">ملاحظة إضافية (اختياري)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="تظهر في سجل المعلم..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={awarding || (targetType === 'student' ? !effectiveStudentId : !effectiveGroupId)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-2.5 px-4 text-xs font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
                <span>{awarding ? 'جاري منح النقاط...' : `اعتماد ومنح +${points} نقطة تميز`}</span>
              </button>
            </form>
          </div>

          {/* Right Column: Teacher-only Honor Roll & Ledger */}
          <div className="lg:col-span-7 space-y-6">
            {/* Top Students Honor Roll */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-display font-bold flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#C89B3C]" />
                  <span>قائمة شرف الطلاب المتفوقين (للمعلم فقط)</span>
                </h3>
                <span className="text-[11px] text-slate-400">أعلى 10 طلاب نقاطاً</span>
              </div>

              {topStudentsHonorRoll.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">لا يوجد طلاب نشطون بعد.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {topStudentsHonorRoll.map((row, idx) => (
                    <div key={row.student.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 text-center font-display font-bold tabular-nums text-[#C89B3C]">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {row.student.fullName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {row.student.grade} {row.groupNames ? `· ${row.groupNames}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-sm text-[#0A192F] dark:text-[#D4AF37] tabular-nums ml-1">
                          {row.points} نقطة
                        </span>
                        <button
                          type="button"
                          disabled={quickBusyId !== null}
                          onClick={() =>
                            handleQuickStudentBonus(
                              row.student,
                              'early_attendance',
                              10,
                              'مكافأة حضور مبكر'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold hover:border-[#C89B3C] disabled:opacity-50"
                          title="منح +10 نقاط حضور مبكر"
                        >
                          <Clock className="w-3 h-3 text-emerald-600" />
                          <span>+10</span>
                        </button>
                        <button
                          type="button"
                          disabled={quickBusyId !== null}
                          onClick={() =>
                            handleQuickStudentBonus(
                              row.student,
                              'full_exam_score',
                              25,
                              'مكافأة تفوق ودرجة كاملة'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold hover:border-[#C89B3C] disabled:opacity-50"
                          title="منح +25 نقطة تفوق"
                        >
                          <Trophy className="w-3 h-3 text-[#C89B3C]" />
                          <span>+25</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Rewards Ledger */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-display font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#C89B3C]" />
                  <span>سجل المكافآت الممنوحة مؤخراً ({pointRewards.length})</span>
                </h3>
              </div>

              {sortedRewards.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  لم تُمنح مكافآت نقاط تميز بعد.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {sortedRewards.map((rw) => (
                    <div key={rw.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {rw.studentName}{' '}
                          {rw.groupName && (
                            <span className="font-normal text-slate-400">· {rw.groupName}</span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {rw.reasonLabel} · <span className="font-mono">{rw.createdAt.slice(0, 10)}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{rw.points}
                        </span>
                        <button
                          type="button"
                          disabled={revokingId === rw.id}
                          onClick={() => handleRevoke(rw)}
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                          title="سحب المكافأة والتراجع عنها"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top View Switcher + Rewards Store Integration */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#C89B3C]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#0A192F] dark:text-white">
                متجر استبدال نقاط التميز
              </h3>
              <p className="text-xs text-slate-500">
                {mode === 'teacher'
                  ? 'أضف الجوائز والمذكرات والخصومات واعتمد طلبات الاستبدال من الطلاب'
                  : `استبدل نقاطك المتاحة (${studentPoints} نقطة) بجوائز وشهادات حقيقية من الأستاذ`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPanelView(panelView === 'store' ? 'leaderboard' : 'store')}
            className="px-4 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black"
          >
            {panelView === 'store' ? 'عرض لوحة الصدارة فقط' : `فتح المتجر والطلبات (${rewardStoreItems.length})`}
          </button>
        </div>

        {mode === 'teacher' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Add Store Item Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!itemTitle.trim()) return;
                setSavingItem(true);
                try {
                  await saveRewardStoreItem({
                    id: makeId('rew'),
                    title: itemTitle.trim(),
                    description: itemDesc.trim() || 'جائزة تحفيزية من الأستاذ',
                    pointsCost: Math.max(5, Number(itemCost) || 50),
                    category: itemCat,
                    stock: Math.max(1, Number(itemStock) || 1),
                    active: true,
                    createdAt: new Date().toISOString(),
                  });
                  setItemTitle('');
                  setItemDesc('');
                  notify?.('success', 'تمت إضافة الجائزة لمتجر نقاط التميز!');
                  await onRefresh?.();
                } finally {
                  setSavingItem(false);
                }
              }}
              className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-900/40"
            >
              <h4 className="text-xs font-black text-[#0A192F] dark:text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-[#C89B3C]" />
                إضافة مكافأة جديدة للمتجر
              </h4>
              <input
                type="text"
                required
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="اسم المكافأة (مثال: مذكرة المراجعة النهائية مجاناً)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
              />
              <input
                type="text"
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                placeholder="وصف مختصر..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block font-bold mb-1">النقاط</label>
                  <input
                    type="number"
                    min={5}
                    value={itemCost}
                    onChange={(e) => setItemCost(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">الكمية</label>
                  <input
                    type="number"
                    min={1}
                    value={itemStock}
                    onChange={(e) => setItemStock(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">الفئة</label>
                  <select
                    value={itemCat}
                    onChange={(e) => setItemCat(e.target.value as RewardStoreCategory)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold"
                  >
                    <option value="certificate">شهادة تقدير</option>
                    <option value="booklet">مذكرة مجانية</option>
                    <option value="discount">خصم اشتراك</option>
                    <option value="privilege">امتياز حصة</option>
                    <option value="gift">هدية عينية</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingItem}
                className="w-full py-2.5 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black disabled:opacity-50"
              >
                {savingItem ? 'جارٍ الحفظ...' : 'نشر الجائزة في متجر الطلاب'}
              </button>
            </form>

            {/* Catalog + Pending Redemptions */}
            <div className="lg:col-span-7 space-y-4">
              {rewardRedemptions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-amber-700 dark:text-amber-300">
                    طلبات استبدال الطلاب ({rewardRedemptions.filter((r) => r.status === 'pending').length} قيد المراجعة)
                  </h4>
                  <div className="max-h-48 overflow-y-auto space-y-2">
                    {rewardRedemptions
                      .slice()
                      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                      .map((rd) => (
                        <div
                          key={rd.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-black text-[#0A192F] dark:text-white">{rd.studentName}</span>
                            <span className="text-slate-500 mx-1.5">طلب:</span>
                            <span className="font-bold text-[#C89B3C]">{rd.itemTitle}</span>
                            <span className="text-[11px] text-slate-400 mr-2 tabular-nums">({rd.pointsCost} نقطة)</span>
                          </div>
                          {rd.status === 'pending' ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyRedeemId === rd.id}
                                onClick={async () => {
                                  setBusyRedeemId(rd.id);
                                  try {
                                    await resolveRewardRedemption(rd, 'approved');
                                    notify?.('success', `تم اعتماد وتسليم مكافأة "${rd.itemTitle}".`);
                                    await onRefresh?.();
                                  } finally {
                                    setBusyRedeemId(null);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> تسليم
                              </button>
                              <button
                                type="button"
                                disabled={busyRedeemId === rd.id}
                                onClick={async () => {
                                  setBusyRedeemId(rd.id);
                                  try {
                                    await resolveRewardRedemption(rd, 'rejected');
                                    notify?.('info', `تم رفض الطلب ورد ${rd.pointsCost} نقطة للطالب.`);
                                    await onRefresh?.();
                                  } finally {
                                    setBusyRedeemId(null);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 font-bold flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" /> رفض ورد النقاط
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`text-[11px] font-black ${
                                rd.status === 'approved' ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {rd.status === 'approved' ? 'معتمد ✓' : 'مرفوض (تم رد النقاط)'}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rewardStoreItems.map((it) => (
                  <div
                    key={it.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-black text-[#0A192F] dark:text-white">{it.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{it.description}</div>
                      <div className="text-[11px] font-black text-[#C89B3C] tabular-nums mt-1">
                        {it.pointsCost} نقطة • المتبقي: {it.stock}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteRewardStoreItem(it.id, it.title);
                        notify?.('info', 'تم حذف المكافأة.');
                        await onRefresh?.();
                      }}
                      className="text-rose-500 hover:text-rose-700 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {rewardStoreItems.filter((i) => i.active).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">لم يضف الأستاذ جوائز في المتجر بعد.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {rewardStoreItems
                  .filter((i) => i.active)
                  .map((it) => {
                    const canAfford = studentPoints >= it.pointsCost && it.stock > 0;
                    return (
                      <div
                        key={it.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-black text-[#0A192F] dark:text-white">{it.title}</span>
                            <span className="text-xs font-black text-[#C89B3C] tabular-nums">{it.pointsCost} نقطة</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{it.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford || busyRedeemId === it.id || !studentId || !studentUid}
                          onClick={async () => {
                            if (!studentId || !studentUid) return;
                            setBusyRedeemId(it.id);
                            try {
                              await requestRewardRedemption({
                                item: it,
                                studentId,
                                studentName: studentName || 'طالب',
                                studentUid,
                              });
                              notify?.('success', `تم إرسال طلب استبدال "${it.title}" للأستاذ!`);
                              await onRefresh?.();
                            } catch (err) {
                              notify?.('error', err instanceof Error ? err.message : 'تعذر الاستبدال.');
                            } finally {
                              setBusyRedeemId(null);
                            }
                          }}
                          className="w-full py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black disabled:opacity-45"
                        >
                          {it.stock < 1
                            ? 'نفدت الكمية'
                            : studentPoints < it.pointsCost
                            ? `ينقصك ${it.pointsCost - studentPoints} نقطة`
                            : busyRedeemId === it.id
                            ? 'جارٍ الإرسال...'
                            : 'استبدال النقاط الآن'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}

            {rewardRedemptions.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-black text-slate-600 dark:text-slate-300">طلبات الاستبدال الخاصة بك</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {rewardRedemptions.map((rd) => (
                    <div
                      key={rd.id}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between"
                    >
                      <span className="font-bold">{rd.itemTitle}</span>
                      <span
                        className={`font-black ${
                          rd.status === 'approved'
                            ? 'text-emerald-600'
                            : rd.status === 'rejected'
                            ? 'text-rose-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {rd.status === 'approved'
                          ? 'معتمد ومسلّم ✓'
                          : rd.status === 'rejected'
                          ? 'مرفوض (رُدت النقاط)'
                          : 'قيد المراجعة'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Digital QR Certificates Studio & Honor Wall (Teacher Mode) */}
      {mode === 'teacher' && (
        <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-bold flex items-center gap-2 text-[#0A192F] dark:text-white">
                <ShieldCheck className="w-5 h-5 text-[#C89B3C]" />
                <span>منصة شهادات التقدير الرقمية الموثقة بـ QR وحائط الشرف</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                أصدر شهادات تقدير رسمية بكود تحقق QR تُحفظ في ملف الطالب وتظهر في بوابته، مع إمكانية تنزيلها PNG أو إرسالها لولي الأمر
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-[#C89B3C]/40 text-xs font-black text-[#C89B3C] tabular-nums">
              الشهادات الصادرة: {issuedCertificates.length}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleIssueCertificate}
              className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3 text-xs"
            >
              <h4 className="font-black text-[#0A192F] dark:text-[#D4AF37]">إصدار شهادة تقدير جديدة</h4>

              <div>
                <label className="block font-bold mb-1">اختر الطالب المكرم</label>
                <select
                  value={effectiveCertStudentId}
                  onChange={(e) => setCertStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                >
                  {activeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} — {s.grade}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1.5">قوالب سريعة</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {CERT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => {
                        setCertTitle(tpl.title);
                        setCertDetail(tpl.detail);
                        setCertPoints(tpl.points);
                      }}
                      className={`px-2.5 py-2 rounded-lg border text-right font-bold transition-colors ${
                        certTitle === tpl.title
                          ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#D4AF37]'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <span className="block truncate">{tpl.title}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">عنوان الشهادة *</label>
                <input
                  type="text"
                  required
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">سبب التكريم ونص الشهادة</label>
                <textarea
                  rows={2}
                  value={certDetail}
                  onChange={(e) => setCertDetail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">نقاط التميز المرفقة بالشهادة</label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={certPoints}
                  onChange={(e) => setCertPoints(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold tabular-nums"
                />
              </div>

              <button
                type="submit"
                disabled={issuingCert || !effectiveCertStudentId}
                className="w-full py-2.5 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <QrCode className="w-4 h-4" />
                <span>{issuingCert ? 'جارٍ إصدار الشهادة...' : 'إصدار وحفظ الشهادة الموثقة'}</span>
              </button>
            </form>

            {/* Honor Wall List */}
            <div className="lg:col-span-7 space-y-3">
              <h4 className="text-xs font-black text-[#0A192F] dark:text-white flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#C89B3C]" />
                <span>حائط الشرف والشهادات الموثقة الصادرة</span>
              </h4>
              {issuedCertificates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                  لم تصدر شهادات QR موثقة بعد — اختر طالباً متميزاً وأصدر له شهادته الأولى لتظهر هنا وفي بوابته!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                  {issuedCertificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="p-3.5 rounded-xl border border-[#C89B3C]/35 bg-gradient-to-br from-amber-50/40 to-white dark:from-slate-900 dark:to-[#0D1B30] flex flex-col justify-between gap-2.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-[#0A192F] dark:text-white truncate">{cert.studentName}</span>
                          <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                            +{cert.points} نقطة
                          </span>
                        </div>
                        <p className="font-bold text-[#C89B3C] mt-0.5 truncate">{cert.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{cert.detail}</p>
                        <p className="text-[10px] font-mono text-slate-400 mt-1">
                          QR: {cert.verifyCode} · {cert.issuedAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewCert(cert)}
                        className="w-full py-1.5 rounded-lg bg-[#0A192F] text-[#D4AF37] font-black text-[11px] inline-flex items-center justify-center gap-1.5"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>معاينة وتحميل الشهادة</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Batch Top-Students ZIP Export Box */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-display font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-2">
                  <FileArchive className="w-4 h-4 text-[#C89B3C]" />
                  <span>تصدير شهادات الأوائل الجماعية (ZIP)</span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  اختر المجموعة وعدد الأوائل لتوليد وتنزيل حزمة شهادات تقدير PNG عالية الجودة موثقة برمز QR بضغطة واحدة
                </p>
              </div>
              <button
                type="button"
                disabled={exportingZip || batchTopWinners.length === 0}
                onClick={handleExportBatchCertificatesZip}
                className="px-4 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>
                  {exportingZip && zipProgress
                    ? `جارٍ تجهيز الشهادة ${zipProgress.current} من ${zipProgress.total}...`
                    : `تصدير جميع الشهادات (${batchTopWinners.length}) ZIP`}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">نطاق الطلاب</label>
                <select
                  value={batchGroupId}
                  onChange={(e) => setBatchGroupId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                >
                  <option value="all">جميع المجموعات ({activeStudents.length} طالب)</option>
                  {activeGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({activeStudents.filter((s) => s.groupIds.includes(g.id)).length} طالب)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">عدد الأوائل</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([3, 5, 10] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setBatchTopCount(cnt)}
                      className={`py-2 rounded-xl border font-black tabular-nums transition-colors ${
                        batchTopCount === cnt
                          ? 'border-[#C89B3C] bg-[#0A192F] text-[#D4AF37]'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      أوائل {cnt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">عنوان الشهادات الجماعية</label>
                <input
                  type="text"
                  value={batchCertTitle}
                  onChange={(e) => setBatchCertTitle(e.target.value)}
                  placeholder="شهادة تفوق وتميز — أوائل المنصة"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                />
              </div>
            </div>

            {batchTopWinners.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {batchTopWinners.map((w) => (
                  <div
                    key={w.student.id}
                    className="px-3 py-1.5 rounded-xl border border-[#C89B3C]/35 bg-amber-50/40 dark:bg-slate-900/60 text-xs flex items-center gap-2"
                  >
                    <span className="font-black text-[#C89B3C] tabular-nums">#{w.rank}</span>
                    <span className="font-bold text-[#0A192F] dark:text-white">{w.student.fullName}</span>
                    <span className="text-[11px] text-slate-500 tabular-nums">({w.points} نقطة)</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Offscreen Batch Certificate Canvas for High-Res PNG ZIP Generation */}
      {batchRenderCert && (
        <div
          style={{ position: 'fixed', left: '-9999px', top: 0, width: '900px', pointerEvents: 'none' }}
          aria-hidden="true"
        >
          <div
            ref={batchCertCanvasRef}
            dir="rtl"
            className="rounded-2xl bg-[#0A192F] text-white p-6"
          >
            <div className="rounded-xl border-2 border-[#D4AF37] p-8 bg-gradient-to-br from-[#0A192F] via-[#0F2442] to-[#0A192F]">
              <div className="border border-[#D4AF37]/40 rounded-lg p-7 space-y-6 text-center">
                <div className="flex items-center justify-between text-xs text-[#D4AF37]/90">
                  <span className="font-bold">منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</span>
                  <span className="font-mono">كود التوثيق: {batchRenderCert.verifyCode}</span>
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#D4AF37] text-xs font-black">
                    <Crown className="w-4 h-4" />
                    <span>المركز #{batchRenderCert.rank} — قائمة الأوائل المعتمدة</span>
                  </div>
                  <h2 className="text-3xl font-display font-black text-[#D4AF37]">
                    {batchRenderCert.title}
                  </h2>
                </div>

                <div className="space-y-2 py-2">
                  <p className="text-sm text-slate-300">
                    تتشرف إدارة المنصة بمنح هذه الشهادة للطالب / الطالبة المتفوق/ة:
                  </p>
                  <p className="text-3xl font-display font-black text-white underline decoration-[#D4AF37]/60 underline-offset-8">
                    {batchRenderCert.studentName}
                  </p>
                  {batchRenderCert.grade && (
                    <p className="text-xs text-[#D4AF37] font-bold pt-1">
                      {batchRenderCert.grade} · {batchRenderCert.groupLabel}
                    </p>
                  )}
                  <p className="text-sm text-slate-200 max-w-xl mx-auto leading-relaxed pt-2">
                    {batchRenderCert.detail}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#D4AF37]/30 flex items-center justify-between gap-4 text-right">
                  <div className="space-y-1 text-xs">
                    <div className="text-slate-400">تاريخ الإصدار</div>
                    <div className="font-mono font-bold text-white">{batchRenderCert.issuedAt}</div>
                    <div className="text-[#D4AF37] font-black">{batchRenderCert.points} نقطة تميز</div>
                  </div>

                  <div className="flex flex-col items-center">
                    <div className="p-1.5 rounded-xl bg-white">
                      <QrCodeSvg
                        value={`${getShareableAppOrigin()}/?cert=${encodeURIComponent(batchRenderCert.id)}&stu=${encodeURIComponent(batchRenderCert.studentId)}`}
                        size={78}
                      />
                    </div>
                    <span className="text-[10px] text-slate-300 mt-1">امسح للتحقق الرسمي</span>
                  </div>

                  <div className="space-y-1 text-xs text-left">
                    <div className="text-slate-400">توقيع مشرف المنصة</div>
                    <div className="font-display font-black text-base text-[#D4AF37]">𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</div>
                    <div className="text-[10px] text-emerald-300 font-bold">✓ موثق إلكترونياً</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Royal Navy & Gold QR Certificate Modal */}
      {previewCert && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#0D1B30] rounded-2xl max-w-3xl w-full p-5 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              <h4 className="text-sm font-black text-[#0A192F] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C89B3C]" />
                <span>معاينة شهادة التقدير الرقمية الموثقة</span>
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingCertPng}
                  onClick={handleDownloadCertificatePng}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingCertPng ? 'جارٍ التحضير...' : 'تحميل PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
                {previewCert.parentPhone && (
                  <a
                    href={buildWhatsAppUrl(
                      previewCert.parentPhone,
                      `تهنئة من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜! تم إصدار "${previewCert.title}" للطالب/ة المتميز/ة: ${previewCert.studentName} (${previewCert.detail}). كود التوثيق: ${previewCert.verifyCode}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>إرسال لولي الأمر</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable / Exportable Royal Navy & Gold Certificate Canvas */}
            <div
              ref={certCanvasRef}
              dir="rtl"
              className="rounded-2xl bg-[#0A192F] text-white p-4 sm:p-6 shadow-inner"
            >
              <div className="rounded-xl border-2 border-[#D4AF37] p-5 sm:p-8 relative bg-gradient-to-br from-[#0A192F] via-[#0F2442] to-[#0A192F]">
                <div className="border border-[#D4AF37]/40 rounded-lg p-5 sm:p-7 space-y-6 text-center">
                  <div className="flex items-center justify-between text-xs text-[#D4AF37]/90">
                    <span className="font-bold">منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</span>
                    <span className="font-mono">كود التوثيق: {previewCert.verifyCode}</span>
                  </div>

                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#D4AF37] text-xs font-black">
                      <Crown className="w-4 h-4" />
                      <span>شهادة شكر وتقدير موثقة</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-black text-[#D4AF37]">
                      {previewCert.title}
                    </h2>
                  </div>

                  <div className="space-y-2 py-2">
                    <p className="text-xs sm:text-sm text-slate-300">
                      تتشرف إدارة المنصة بمنح هذه الشهادة للطالب / الطالبة المتميز/ة:
                    </p>
                    <p className="text-2xl sm:text-3xl font-display font-black text-white underline decoration-[#D4AF37]/60 underline-offset-8">
                      {previewCert.studentName}
                    </p>
                    {previewCert.grade && (
                      <p className="text-xs text-[#D4AF37] font-bold pt-1">{previewCert.grade}</p>
                    )}
                    <p className="text-xs sm:text-sm text-slate-200 max-w-xl mx-auto leading-relaxed pt-2">
                      {previewCert.detail}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-4 text-right">
                    <div className="space-y-1 text-xs">
                      <div className="text-slate-400">تاريخ الإصدار</div>
                      <div className="font-mono font-bold text-white">{previewCert.issuedAt}</div>
                      <div className="text-[#D4AF37] font-black">+{previewCert.points} نقطة تميز</div>
                    </div>

                    <div className="flex flex-col items-center">
                      <div className="p-1.5 rounded-xl bg-white">
                        <QrCodeSvg
                          value={`${getShareableAppOrigin()}/?cert=${encodeURIComponent(previewCert.id)}&stu=${encodeURIComponent(previewCert.studentId)}`}
                          size={76}
                        />
                      </div>
                      <span className="text-[10px] text-slate-300 mt-1">امسح للتحقق الرسمي</span>
                    </div>

                    <div className="space-y-1 text-xs text-left">
                      <div className="text-slate-400">توقيع مشرف المنصة</div>
                      <div className="font-display font-black text-base text-[#D4AF37]">𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</div>
                      <div className="text-[10px] text-emerald-300 font-bold">✓ موثق إلكترونياً</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
