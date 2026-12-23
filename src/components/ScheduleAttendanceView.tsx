import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Copy,
  FileDown,
  MessageCircle,
  Plus,
  Presentation,
  Printer,
  QrCode,
  Send,
  Star,
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { copyTextSafely, formatUserError } from '../lib/clipboard';
import type {
  Announcement,
  AttendanceRecord,
  AttendanceStatus,
  Evaluation,
  Exam,
  ExamAttempt,
  Group,
  HallBookingEntry,
  HallSeatCount,
  LibraryItem,
  MakeupRequest,
  Payment,
  PlatformSettings,
  PointReward,
  QuestionBankItem,
  ScheduleSlot,
  SmartWhiteboard,
  Student,
  StudentAchievementState,
} from '../types';
import type { PublishedPosterDeck } from '../types/poster';
import { DAYS_OF_WEEK } from '../types';
import {
  checkAndDispatchConsecutiveAbsenceAlerts,
  deleteScheduleSlot,
  detectScheduleConflict,
  getStudentConsecutiveAbsences,
  grantExcellencePoints,
  makeId,
  saveAttendanceBatch,
  saveEvaluation,
  saveScheduleSlot,
  syncAllGroupLeaderboards,
  updateMakeupRequestStatus,
  type ConsecutiveAbsenceAlertResult,
} from '../services/platformService';
import { buildAbsenceWhatsAppMessage, buildWhatsAppUrl } from '../lib/whatsapp';
import { QRScannerModal } from './QRScannerModal';
import { HallBookingsPanel } from './HallBookingsPanel';
import { ConfirmModal } from './TeacherBrand';
import { ThursdayDigestModal } from './ThursdayDigestModal';
import { GroupPrintSheetModal } from './GroupPrintSheetModal';
import { ClassOpeningModal } from './ClassOpeningModal';
import { EndSessionSummaryModal } from './EndSessionSummaryModal';
import { loadCloudPulseFeed, type CloudPulseEntry } from '../lib/cloudSyncHelpers';

interface ScheduleAttendanceViewProps {
  students: Student[];
  groups: Group[];
  schedule: ScheduleSlot[];
  attendance: AttendanceRecord[];
  evaluations: Evaluation[];
  announcements?: Announcement[];
  makeupRequests?: MakeupRequest[];
  exams?: Exam[];
  attempts?: ExamAttempt[];
  payments?: Payment[];
  libraryItems?: LibraryItem[];
  whiteboards?: SmartWhiteboard[];
  publishedPosterDecks?: PublishedPosterDeck[];
  questionBank?: QuestionBankItem[];
  settings?: PlatformSettings;
  hallBookings?: HallBookingEntry[];
  hallSeatCounts?: HallSeatCount[];
  initialSubTab?: 'schedule' | 'attendance' | 'halls' | 'evaluations';
  subAction?: string;
  subActionNonce?: number;
  onNavigateToSection?: (section: 'library' | 'poster_studio' | 'smart_whiteboard' | 'exams', subAction?: string) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ScheduleAttendanceView: React.FC<ScheduleAttendanceViewProps> = ({
  students,
  groups,
  schedule,
  attendance,
  evaluations,
  announcements = [],
  makeupRequests = [],
  exams = [],
  attempts = [],
  payments = [],
  libraryItems = [],
  whiteboards = [],
  publishedPosterDecks = [],
  questionBank = [],
  settings,
  hallBookings = [],
  hallSeatCounts = [],
  initialSubTab = 'schedule',
  subAction,
  subActionNonce,
  onNavigateToSection,
  onRefresh,
  notify,
}) => {
  const [subTab, setSubTab] = useState<'schedule' | 'attendance' | 'halls' | 'evaluations'>(initialSubTab);
  const [prepCardOpen, setPrepCardOpen] = useState(true);
  const [quickQuizOpen, setQuickQuizOpen] = useState(false);
  const [quickQuizRevealMap, setQuickQuizRevealMap] = useState<Record<string, boolean>>({});
  const [classOpeningOpen, setClassOpeningOpen] = useState(false);
  const [thursdayDigestOpen, setThursdayDigestOpen] = useState(false);
  const [groupPrintOpen, setGroupPrintOpen] = useState(false);
  const [endSessionOpen, setEndSessionOpen] = useState(false);
  const [pulseFeed, setPulseFeed] = useState<CloudPulseEntry[]>([]);
  useEffect(() => {
    let active = true;
    void loadCloudPulseFeed().then((rows) => {
      if (active) setPulseFeed(rows);
    });
    return () => {
      active = false;
    };
  }, []);
  const makeupSectionRef = useRef<HTMLDivElement | null>(null);
  const reportsSectionRef = useRef<HTMLDivElement | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [recentAbsenceAlerts, setRecentAbsenceAlerts] = useState<ConsecutiveAbsenceAlertResult['alerts']>([]);
  const [busyMakeupId, setBusyMakeupId] = useState<string | null>(null);

  // Schedule state
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ScheduleSlot | null>(null);
  const [dayOfWeek, setDayOfWeek] = useState<(typeof DAYS_OF_WEEK)[number]>('السبت');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:30');
  const [slotGroupId, setSlotGroupId] = useState(groups[0]?.id || '');
  const [slotNotes, setSlotNotes] = useState('');
  const [conflictPrompt, setConflictPrompt] = useState<{
    conflicting: ScheduleSlot;
    pendingSlot: ScheduleSlot;
  } | null>(null);

  // Attendance state
  const [attGroupId, setAttGroupId] = useState(groups[0]?.id || '');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [lessonTitle, setLessonTitle] = useState('');
  const [reportScope, setReportScope] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [attDrafts, setAttDrafts] = useState<
    Record<
      string,
      {
        status: AttendanceStatus;
        lateMinutes: number;
        earlyArrival: boolean;
        recitation: string;
        homework: string;
        performance: number;
        notes: string;
      }
    >
  >({});

  // Evaluation state
  const [evalStudentId, setEvalStudentId] = useState('');
  const [evalDate, setEvalDate] = useState(new Date().toISOString().slice(0, 10));
  const [evalLevel, setEvalLevel] = useState('ممتاز');
  const [participation, setParticipation] = useState(9);
  const [recitationLevel, setRecitationLevel] = useState(9);
  const [homeworkPerf, setHomeworkPerf] = useState(9);
  const [quizScore, setQuizScore] = useState(10);
  const [strengths, setStrengths] = useState('');
  const [needsFollowUp, setNeedsFollowUp] = useState('');
  const [parentVisibleNote, setParentVisibleNote] = useState('');

  const activeStudentsInGroup = useMemo(
    () => students.filter((s) => !s.isArchived && s.groupIds.includes(attGroupId)),
    [students, attGroupId]
  );

  const quickSessionPrep = useMemo(() => {
    const group = groups.find((g) => g.id === attGroupId);
    const groupSlots = schedule.filter((s) => s.groupId === attGroupId);
    const groupStuIds = new Set(activeStudentsInGroup.map((s) => s.id));

    // Repeat absentees (>= 2 recorded absences)
    const absenteeCounts = new Map<string, { student: Student; count: number }>();
    for (const stu of activeStudentsInGroup) {
      const count = attendance.filter((a) => a.studentId === stu.id && a.status === 'absent').length;
      if (count >= 2) absenteeCounts.set(stu.id, { student: stu, count });
    }
    const repeatAbsentees = Array.from(absenteeCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Recent weak exam topics / low-average exams among students in this group
    const topicMissStats = new Map<string, { label: string; lowCount: number; avgPctSum: number; total: number }>();
    for (const att of attempts) {
      if (!groupStuIds.has(att.studentId) || att.status === 'in_progress' || !att.maxScore) continue;
      const pct = Math.round(((att.totalScore ?? att.objectiveScore ?? 0) / att.maxScore) * 100);
      const examObj = exams.find((e) => e.id === att.examId);
      const label = examObj?.title || att.examTitle || 'امتحان عام';
      const entry = topicMissStats.get(label) || { label, lowCount: 0, avgPctSum: 0, total: 0 };
      entry.total += 1;
      entry.avgPctSum += pct;
      if (pct < 70) entry.lowCount += 1;
      topicMissStats.set(label, entry);
    }

    const weakAreas = Array.from(topicMissStats.values())
      .map((item) => ({
        label: item.label,
        avgPct: item.total > 0 ? Math.round(item.avgPctSum / item.total) : 0,
        lowCount: item.lowCount,
      }))
      .filter((item) => item.lowCount > 0 || item.avgPct < 75)
      .sort((a, b) => a.avgPct - b.avgPct)
      .slice(0, 3);

    const curMonth = new Date().toISOString().slice(0, 7);
    // Last recorded session date for this group
    const groupAttDates = Array.from(
      new Set(attendance.filter((a) => a.groupId === attGroupId).map((a) => a.date))
    ).sort((a, b) => b.localeCompare(a));
    const lastSessionDate = groupAttDates[0] || '';
    const lastSessionAbsentees = lastSessionDate
      ? activeStudentsInGroup.filter((stu) =>
          attendance.some(
            (a) =>
              a.groupId === attGroupId &&
              a.date === lastSessionDate &&
              a.studentId === stu.id &&
              a.status === 'absent'
          )
        )
      : [];

    // Homework defaulters in last session
    const hwDefaulters = lastSessionDate
      ? activeStudentsInGroup.filter((stu) =>
          attendance.some(
            (a) =>
              a.groupId === attGroupId &&
              a.date === lastSessionDate &&
              a.studentId === stu.id &&
              (a.homework === 'لم يتم' || a.homework === 'ناقص')
          )
        )
      : [];

    // Payment defaulters for current month
    const paymentDefaulters = activeStudentsInGroup.filter((stu) => {
      const paidThisMonth = payments
        .filter((p) => p.studentId === stu.id && p.monthKey === curMonth)
        .reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0);
      return paidThisMonth < (Number(stu.monthlyFee) || 0);
    });

    // Ready assets for this group's grade/subject (or matching lessonTitle)
    const lessonKey = lessonTitle.trim().toLowerCase();
    const readyLibraries = libraryItems
      .filter(
        (it) =>
          (!group?.grade || it.grade === group.grade) &&
          (!group?.subject || it.subject === group.subject)
      )
      .sort((a, b) => {
        const aMatch = lessonKey && `${a.title} ${a.lesson || ''}`.toLowerCase().includes(lessonKey) ? 1 : 0;
        const bMatch = lessonKey && `${b.title} ${b.lesson || ''}`.toLowerCase().includes(lessonKey) ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 3);

    const readyPosters = publishedPosterDecks
      .filter(
        (d) =>
          (!group?.grade || d.grade === group.grade) &&
          (!group?.subject || d.subject === group.subject)
      )
      .slice(0, 3);

    const readyWhiteboards = whiteboards
      .filter(
        (wb) =>
          (!group?.grade || wb.grade === group.grade) &&
          (!group?.subject || wb.subject === group.subject)
      )
      .slice(0, 3);

    const quickFiveQuestions = questionBank
      .filter((q) => {
        if (group?.grade && q.grade !== group.grade) return false;
        if (group?.subject && q.subject !== group.subject) return false;
        return true;
      })
      .sort((a, b) => {
        const aMatch = lessonKey && `${a.lesson || ''} ${a.prompt}`.toLowerCase().includes(lessonKey) ? 1 : 0;
        const bMatch = lessonKey && `${b.lesson || ''} ${b.prompt}`.toLowerCase().includes(lessonKey) ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 5);

    const summaryText = [
      `خطة تحضير حصة: ${group?.name || 'المجموعة'} (${attDate})`,
      lessonTitle ? `عنوان الدرس: ${lessonTitle}` : '',
      groupSlots.length > 0
        ? `المواعيد: ${groupSlots.map((s) => `${s.dayOfWeek} (${s.startTime}-${s.endTime})`).join(' · ')}`
        : '',
      lastSessionAbsentees.length > 0
        ? `غياب الحصة الماضية (${lastSessionDate}): ${lastSessionAbsentees.map((s) => s.fullName).join('، ')}`
        : 'لا يوجد غياب في آخر حصة مسجلة.',
      hwDefaulters.length > 0
        ? `متأخرون عن الواجب: ${hwDefaulters.map((s) => s.fullName).join('، ')}`
        : '',
      paymentDefaulters.length > 0
        ? `طلاب عليهم اشتراك مستحق (${curMonth}): ${paymentDefaulters.length}`
        : '',
      weakAreas.length > 0
        ? `موضوعات تحتاج مراجعة سريعة: ${weakAreas.map((w) => `${w.label} (متوسط ${w.avgPct}%)`).join(' | ')}`
        : 'أداء المجموعة مستقر في الاختبارات المسجلة.',
    ]
      .filter(Boolean)
      .join('\n');

    return {
      group,
      groupSlots,
      repeatAbsentees,
      lastSessionDate,
      lastSessionAbsentees,
      hwDefaulters,
      paymentDefaulters,
      readyLibraries,
      readyPosters,
      readyWhiteboards,
      quickFiveQuestions,
      weakAreas,
      summaryText,
    };
  }, [
    groups,
    schedule,
    attGroupId,
    activeStudentsInGroup,
    attendance,
    attempts,
    exams,
    payments,
    libraryItems,
    publishedPosterDecks,
    whiteboards,
    questionBank,
    attDate,
    lessonTitle,
  ]);

  const openNewSlot = () => {
    setEditingSlot(null);
    setDayOfWeek('السبت');
    setStartTime('16:00');
    setEndTime('17:30');
    setSlotGroupId(groups[0]?.id || '');
    setSlotNotes('');
    setSlotModalOpen(true);
  };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'schedule') {
      setSubTab('schedule');
    } else if (subAction === 'add_slot') {
      setSubTab('schedule');
      openNewSlot();
    } else if (subAction === 'attendance') {
      setSubTab('attendance');
    } else if (subAction === 'halls') {
      setSubTab('halls');
    } else if (subAction === 'evaluations') {
      setSubTab('evaluations');
    } else if (subAction === 'makeups') {
      setSubTab('attendance');
      window.setTimeout(() => {
        if (makeupSectionRef.current) {
          makeupSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          notify('info', 'لا توجد طلبات تعويض حصص معلقة أو مسجلة حالياً.');
        }
      }, 80);
    } else if (subAction === 'attendance_reports') {
      setSubTab('attendance');
      window.setTimeout(() => {
        reportsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subAction, subActionNonce]);

  const openEditSlot = (slot: ScheduleSlot) => {
    setEditingSlot(slot);
    setDayOfWeek(slot.dayOfWeek);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setSlotGroupId(slot.groupId);
    setSlotNotes(slot.notes || '');
    setSlotModalOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const grp = groups.find((g) => g.id === slotGroupId);
    if (!grp) {
      notify('error', 'يرجى اختيار المجموعة.');
      return;
    }
    if (endTime <= startTime) {
      notify('error', 'يجب أن يكون وقت نهاية الحصة بعد وقت البداية.');
      return;
    }
    const candidate: ScheduleSlot = {
      id: editingSlot ? editingSlot.id : makeId('slot'),
      dayOfWeek,
      startTime,
      endTime,
      groupId: grp.id,
      groupName: grp.name,
      subject: grp.subject,
      grade: grp.grade,
      color: grp.color || '#0A192F',
      notes: slotNotes.trim(),
      createdAt: editingSlot?.createdAt || new Date().toISOString(),
    };

    const conflict = detectScheduleConflict(schedule, candidate, editingSlot?.id);
    if (conflict) {
      setConflictPrompt({ conflicting: conflict, pendingSlot: candidate });
      return;
    }

    try {
      await saveScheduleSlot(candidate);
      notify('success', 'تم حفظ موعد الحصة في الجدول الأسبوعي.');
      setSlotModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ موعد الحصة.'));
    }
  };

  const getDraft = (studentId: string) => {
    if (attDrafts[studentId]) return attDrafts[studentId];
    const existing = attendance.find(
      (a) => a.studentId === studentId && a.groupId === attGroupId && a.date === attDate
    );
    return {
      status: existing?.status || 'present',
      lateMinutes: existing?.lateMinutes || 0,
      earlyArrival: existing?.earlyArrival || false,
      recitation: existing?.recitation || 'جيد جداً',
      homework: existing?.homework || 'مكتمل',
      performance: existing?.performance || 8,
      notes: existing?.notes || '',
    };
  };

  const updateDraft = (studentId: string, patch: Partial<ReturnType<typeof getDraft>>) => {
    const current = getDraft(studentId);
    setAttDrafts((prev) => ({
      ...prev,
      [studentId]: { ...current, ...patch },
    }));
  };

  const handleMarkAllPresentEarly = () => {
    for (const stu of activeStudentsInGroup) {
      const d = getDraft(stu.id);
      if (d.status === 'present') {
        updateDraft(stu.id, { earlyArrival: true });
      }
    }
    notify('info', 'تم تحديد جميع الطلاب الحاضرين كحضور مبكر (+10 نقاط تميز عند الحفظ).');
  };

  const handleSaveAttendance = async () => {
    if (activeStudentsInGroup.length === 0) {
      notify('error', 'لا يوجد طلاب في هذه المجموعة لتسجيل حضورهم.');
      return;
    }
    const currentGroup = groups.find((g) => g.id === attGroupId);
    const records: AttendanceRecord[] = activeStudentsInGroup.map((stu) => {
      const d = getDraft(stu.id);
      const existing = attendance.find(
        (a) => a.studentId === stu.id && a.groupId === attGroupId && a.date === attDate
      );
      const isEarly = d.status === 'present' && Boolean(d.earlyArrival);
      return {
        id: existing ? existing.id : `${attDate}_${attGroupId}_${stu.id}`,
        studentId: stu.id,
        studentName: stu.fullName,
        groupId: attGroupId,
        date: attDate,
        lessonTitle: lessonTitle.trim() || 'حصة دراسية',
        status: d.status,
        lateMinutes: d.status === 'late' ? Number(d.lateMinutes) || 0 : 0,
        earlyArrival: isEarly,
        bonusPoints: isEarly ? 10 : 0,
        recitation: d.recitation,
        homework: d.homework,
        performance: Number(d.performance) || 8,
        notes: d.notes,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
    });
    try {
      await saveAttendanceBatch(records);

      let earlyGrantedCount = 0;
      for (const rec of records) {
        if (rec.status === 'present' && rec.earlyArrival) {
          const res = await grantExcellencePoints({
            studentId: rec.studentId,
            studentName: rec.studentName || 'طالب',
            groupId: attGroupId,
            groupName: currentGroup?.name || '',
            points: 10,
            reason: 'early_attendance',
            reasonLabel: `حضور مبكر لحصة ${rec.date}`,
            sourceId: `att_early_${rec.id}`,
          });
          if (!res.duplicate) earlyGrantedCount++;
        }
      }

      if (earlyGrantedCount > 0) {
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
      }

      const alertRes = await checkAndDispatchConsecutiveAbsenceAlerts({
        savedRecords: records,
        allAttendance: attendance,
        students,
        groups,
        schedule,
        existingAnnouncements: announcements,
      });
      if (alertRes.triggeredCount > 0) {
        setRecentAbsenceAlerts(alertRes.alerts);
        notify(
          'info',
          `تم حفظ الحضور${
            earlyGrantedCount > 0 ? ` ومنح +10 نقاط حضور مبكر لـ ${earlyGrantedCount} طالب` : ''
          } وإصدار ${alertRes.triggeredCount} إشعاراً تلقائياً للغياب المتكرر.`
        );
      } else {
        notify(
          'success',
          `تم حفظ سجل الحضور لـ ${records.length} طالب${
            earlyGrantedCount > 0 ? ` ومنح +10 نقاط حضور مبكر لـ ${earlyGrantedCount} طالب` : ''
          }.`
        );
      }
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ سجل الحضور.'));
    }
  };

  const handleQrDetected = (rawCode: string) => {
    const cleaned = rawCode.trim();
    const extractedId = cleaned.startsWith('MRABOO_STU:') ? cleaned.slice('MRABOO_STU:'.length) : cleaned;
    const stu = students.find(
      (s) =>
        !s.isArchived &&
        (s.id === extractedId || (s.studentCode && s.studentCode.toUpperCase() === cleaned.toUpperCase()))
    );
    if (!stu) {
      notify('error', `لم يتم العثور على طالب مطابق للكود: ${cleaned}`);
      return;
    }
    if (!stu.groupIds.includes(attGroupId)) {
      if (stu.groupIds.length > 0) {
        setAttGroupId(stu.groupIds[0]);
      }
    }
    updateDraft(stu.id, { status: 'present', earlyArrival: true });
    notify('success', `تم تسجيل حضور "${stu.fullName}" مبكراً عبر QR (+10 نقاط تميز عند الحفظ).`);
  };

  const filteredAttendanceReport = useMemo(() => {
    const base = new Date(attDate);
    return attendance.filter((a) => {
      if (attGroupId && a.groupId !== attGroupId) return false;
      if (reportScope === 'daily') return a.date === attDate;
      if (reportScope === 'monthly') return a.date.slice(0, 7) === attDate.slice(0, 7);
      // weekly: within 7 days
      const diff = Math.abs((base.getTime() - new Date(a.date).getTime()) / (1000 * 60 * 60 * 24));
      return diff <= 7;
    });
  }, [attendance, attGroupId, attDate, reportScope]);

  const exportAttendanceCsv = () => {
    const headers = ['التاريخ,الطالب,الدرس,الحالة,دقائق التأخير,التسميع,الواجب,التقييم,ملاحظات'];
    const rows = filteredAttendanceReport.map(
      (r) =>
        `${r.date},"${r.studentName || r.studentId}","${r.lessonTitle || ''}",${r.status},${
          r.lateMinutes || 0
        },"${r.recitation || ''}","${r.homework || ''}",${r.performance || 0},"${r.notes || ''}"`
    );
    const blob = new Blob(['\uFEFF' + [...headers, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-${reportScope}-${attDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === evalStudentId);
    if (!stu) {
      notify('error', 'يرجى اختيار الطالب.');
      return;
    }
    await saveEvaluation({
      id: makeId('eval'),
      studentId: stu.id,
      studentName: stu.fullName,
      date: evalDate,
      level: evalLevel,
      participation,
      recitationLevel,
      homeworkPerformance: homeworkPerf,
      quizScore,
      strengths: strengths.trim(),
      needsFollowUp: needsFollowUp.trim(),
      parentVisibleNote: parentVisibleNote.trim(),
      createdAt: new Date().toISOString(),
    });
    notify('success', `تم إضافة التقييم التعليمي للطالب ${stu.fullName}.`);
    setStrengths('');
    setNeedsFollowUp('');
    setParentVisibleNote('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              subTab === 'schedule'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            الجدول الأسبوعي
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'attendance'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            الحضور والتسميع
          </button>
          <button
            type="button"
            onClick={() => setSubTab('halls')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'halls'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Building2 className="w-4 h-4 text-[#C89B3C]" />
            <span>حجز القاعات والتذاكر ({hallBookings.filter((b) => b.status !== 'cancelled').length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('evaluations')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'evaluations'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            التقييم والمتابعة
          </button>
        </div>

        {subTab === 'schedule' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الجدول</span>
            </button>
            <button
              type="button"
              onClick={openNewSlot}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إضافة حصة</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: WEEKLY SCHEDULE */}
      {subTab === 'schedule' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {DAYS_OF_WEEK.map((day) => {
            const daySlots = schedule
              .filter((s) => s.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div
                key={day}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#C89B3C]" />
                    <span>{day}</span>
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {daySlots.length} {daySlots.length === 0 ? '(متاح بالكامل)' : 'حصص مشغولة'}
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    لا توجد حصص مجدولة — اليوم متاح للحجز.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {daySlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: slot.color || '#0A192F' }}
                            />
                            <p className="text-sm font-bold truncate">{slot.groupName}</p>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {slot.subject} · {slot.grade}
                          </p>
                          <p className="text-xs font-mono tabular-nums text-[#C89B3C] mt-1 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {slot.startTime} — {slot.endTime}
                            </span>
                          </p>
                          {slot.notes && <p className="text-xs text-slate-400 mt-1">{slot.notes}</p>}
                        </div>
                        <div className="flex flex-col gap-1 no-print">
                          <button
                            type="button"
                            onClick={() => openEditSlot(slot)}
                            className="text-xs text-blue-600 hover:underline"
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteScheduleSlot(slot.id);
                              notify('success', 'تم حذف الحصة.');
                              await onRefresh();
                            }}
                            className="text-xs text-red-600 hover:underline"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: ATTENDANCE & HOMEWORK */}
      {subTab === 'attendance' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 no-print">
            <div>
              <label className="block text-xs font-semibold mb-1">المجموعة</label>
              <select
                value={attGroupId}
                onChange={(e) => {
                  setAttGroupId(e.target.value);
                  setAttDrafts({});
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">تاريخ الحصة</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => {
                  setAttDate(e.target.value);
                  setAttDrafts({});
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">الدرس الذي تم شرحه اليوم</label>
              <input
                type="text"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="مثال: إعراب الفعل المضارع / الحملة الفرنسية على مصر"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Quick Session Prep Card */}
          <div className="rounded-2xl border border-[#C89B3C]/40 bg-gradient-to-br from-[#0A192F]/[0.03] to-[#C89B3C]/[0.06] dark:from-[#0D1B30] dark:to-[#13294B]/70 overflow-hidden">
            <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPrepCardOpen((prev) => !prev)}
                className="flex items-center gap-2 text-right"
              >
                <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                <span className="text-sm font-black text-[#0A192F] dark:text-white">
                  كارت تحضير الحصة السريع — {quickSessionPrep.group?.name || 'المجموعة'}
                </span>
                {prepCardOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>
              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => setClassOpeningOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-black whitespace-nowrap"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  <span>افتتاحية الحصة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEndSessionOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-3 py-1.5 text-xs font-black whitespace-nowrap hover:bg-rose-700"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>إنهاء الحصة وواتساب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setThursdayDigestOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ملخص الخميس</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGroupPrintOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>كشف PDF</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafely(quickSessionPrep.summaryText);
                    notify(ok ? 'success' : 'error', ok ? 'تم نسخ خطة تحضير الحصة.' : 'تعذر نسخ الخطة.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ خطة الحصة</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-xs font-black whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الكارت</span>
                </button>
              </div>
            </div>

            {prepCardOpen && (
              <div className="p-5 space-y-4 text-xs">
                {/* Quick Post-Session Understanding Check Feedback Summary (Cloud Synced) */}
                {(() => {
                  const needHelp = pulseFeed.filter((f) => f.rating === 'confused').slice(0, 4);
                  if (needHelp.length === 0) return null;
                  return (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-bold text-amber-900 dark:text-amber-200">
                        استطلاع الفهم بعد آخر حصة (متزامن سحابياً): {needHelp.length} طلاب طلبوا إعادة شرح سريعة
                        {needHelp.some((h) => h.note) && (
                          <span className="font-normal block text-[11px] mt-0.5">
                            أبرز النقاط: {needHelp.filter((h) => h.note).map((h) => `${h.studentName}: «${h.note}»`).join(' · ')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <div className="font-bold text-[#0A192F] dark:text-[#D4AF37]">بيانات الحصة والجدول</div>
                    <p className="font-bold text-slate-700 dark:text-slate-200">
                      الدرس: {lessonTitle || 'لم يُحدد عنوان الدرس بعد'}
                    </p>
                    {quickSessionPrep.groupSlots.length > 0 ? (
                      <div className="space-y-0.5 text-[11px] text-slate-500">
                        {quickSessionPrep.groupSlots.map((sl) => (
                          <div key={sl.id}>
                            {sl.dayOfWeek}: {sl.startTime} — {sl.endTime}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">لا توجد مواعيد مجدولة لهذه المجموعة.</p>
                    )}
                  </div>

                  <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <div className="font-bold text-rose-700 dark:text-rose-400">
                      غياب الحصة الماضية ({quickSessionPrep.lastSessionAbsentees.length})
                    </div>
                    {quickSessionPrep.lastSessionAbsentees.length === 0 ? (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        حضور كامل في آخر حصة مسجلة.
                      </p>
                    ) : (
                      <ul className="space-y-1 text-[11px]">
                        {quickSessionPrep.lastSessionAbsentees.slice(0, 4).map((s) => (
                          <li key={s.id} className="font-semibold truncate text-slate-700 dark:text-slate-200">
                            {s.fullName}
                          </li>
                        ))}
                      </ul>
                    )}
                    {quickSessionPrep.lastSessionDate && (
                      <p className="text-[10px] text-slate-400 font-mono">بتاريخ {quickSessionPrep.lastSessionDate}</p>
                    )}
                  </div>

                  <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <div className="font-bold text-amber-700 dark:text-amber-400">
                      المتأخرون (واجب / اشتراك)
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      تقصير واجب آخر حصة: <strong>{quickSessionPrep.hwDefaulters.length}</strong> طالب
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      اشتراك الشهر غير مكتمل: <strong>{quickSessionPrep.paymentDefaulters.length}</strong> طالب
                    </p>
                    {quickSessionPrep.weakAreas[0] && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 truncate">
                        للمراجعة: {quickSessionPrep.weakAreas[0].label} ({quickSessionPrep.weakAreas[0].avgPct}%)
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                    <div className="font-bold text-emerald-700 dark:text-emerald-400">
                      أدوات الدرس الجاهزة
                    </div>
                    <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      <div>ملخصات مكتبة: {quickSessionPrep.readyLibraries.length}</div>
                      <div>إنفوجرافيك جاهز: {quickSessionPrep.readyPosters.length}</div>
                      <div>سبورات ذكية: {quickSessionPrep.readyWhiteboards.length}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1 no-print">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickQuizRevealMap({});
                          setQuickQuizOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                      >
                        <Star className="w-3 h-3" />
                        <span>اختبار سريع ({quickSessionPrep.quickFiveQuestions.length} أسئلة)</span>
                      </button>
                      {onNavigateToSection && quickSessionPrep.readyPosters.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onNavigateToSection('poster_studio')}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-bold"
                        >
                          الإنفوجرافيك
                        </button>
                      )}
                      {onNavigateToSection && quickSessionPrep.readyWhiteboards.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onNavigateToSection('smart_whiteboard')}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-bold"
                        >
                          السبورة
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#C89B3C]" />
                <span>تسجيل حضور المجموعة ({activeStudentsInGroup.length} طالب)</span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleMarkAllPresentEarly}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 px-3 py-2 text-xs font-bold"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>تحديد الحاضرين مبكراً (+10)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] px-3.5 py-2 text-xs font-bold"
                >
                  <QrCode className="w-4 h-4" />
                  <span>مسح QR للحضور</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAttendance}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-4 py-2 text-xs font-semibold"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
                  <span>حفظ حضور المجموعة بالكامل</span>
                </button>
              </div>
            </div>

            {recentAbsenceAlerts.length > 0 && (
              <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    تم إرسال إشعارات تلقائية لغياب حصتين متتاليتين عبر واجهة الإعلانات لـ ({recentAbsenceAlerts.length}) طلاب:
                  </span>
                  <button
                    type="button"
                    onClick={() => setRecentAbsenceAlerts([])}
                    className="text-[11px] underline"
                  >
                    إخفاء
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentAbsenceAlerts.map((al) => {
                    const waUrl = buildWhatsAppUrl(
                      al.student.parentPhone,
                      buildAbsenceWhatsAppMessage({
                        parentName: al.student.parentName,
                        studentName: al.student.fullName,
                        groupName: al.groupName,
                        date: al.dates[0] || attDate,
                        consecutiveCount: al.dates.length,
                        scheduleSummary: al.scheduleSummary,
                      })
                    );
                    return (
                      <a
                        key={al.announcementId}
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold hover:bg-emerald-700"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>إبلاغ ولي أمر {al.student.fullName} واتساب</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {activeStudentsInGroup.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">
                لا يوجد طلاب مسجلون في هذه المجموعة حتى الآن.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">الطالب</th>
                      <th className="py-3 px-4">الحالة</th>
                      <th className="py-3 px-4">حضور مبكر (+10)</th>
                      <th className="py-3 px-4">دقائق التأخير</th>
                      <th className="py-3 px-4">التسميع</th>
                      <th className="py-3 px-4">الواجب</th>
                      <th className="py-3 px-4">الأداء (/10)</th>
                      <th className="py-3 px-4">ملاحظات وتواصل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeStudentsInGroup.map((stu) => {
                      const d = getDraft(stu.id);
                      const priorStreak = getStudentConsecutiveAbsences(
                        stu.id,
                        attGroupId,
                        attendance.filter((a) => a.date < attDate)
                      ).length;
                      const currentGroupName = groups.find((g) => g.id === attGroupId)?.name;
                      const groupSlotSummary = schedule
                        .filter((sl) => sl.groupId === attGroupId)
                        .map((sl) => `${sl.dayOfWeek} ${sl.startTime}`)
                        .join(' · ');
                      const waUrl = buildWhatsAppUrl(
                        stu.parentPhone,
                        buildAbsenceWhatsAppMessage({
                          parentName: stu.parentName,
                          studentName: stu.fullName,
                          groupName: currentGroupName,
                          date: attDate,
                          consecutiveCount: d.status === 'absent' ? priorStreak + 1 : 1,
                          scheduleSummary: groupSlotSummary,
                        })
                      );
                      return (
                        <tr key={stu.id}>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                            <div>{stu.fullName}</div>
                            {priorStreak >= 1 && (
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                تغيب الحصة السابقة ({priorStreak}) — الغياب اليوم يصدر إشعاراً تلقائياً
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={d.status}
                              onChange={(e) => {
                                const nextStatus = e.target.value as AttendanceStatus;
                                updateDraft(stu.id, {
                                  status: nextStatus,
                                  earlyArrival: nextStatus === 'present' ? d.earlyArrival : false,
                                });
                              }}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                            >
                              <option value="present">حاضر</option>
                              <option value="absent">غائب</option>
                              <option value="late">متأخر</option>
                              <option value="excused">مستأذن</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            {d.status === 'present' ? (
                              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={Boolean(d.earlyArrival)}
                                  onChange={(e) =>
                                    updateDraft(stu.id, { earlyArrival: e.target.checked })
                                  }
                                  className="rounded border-slate-300 text-[#C89B3C]"
                                />
                                <span
                                  className={`text-[11px] font-bold tabular-nums ${
                                    d.earlyArrival
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {d.earlyArrival ? '+10 نقاط' : 'عادي'}
                                </span>
                              </label>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="number"
                              min={0}
                              disabled={d.status !== 'late'}
                              value={d.lateMinutes}
                              onChange={(e) =>
                                updateDraft(stu.id, { lateMinutes: Number(e.target.value) })
                              }
                              className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums disabled:opacity-40"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="text"
                              value={d.recitation}
                              onChange={(e) => updateDraft(stu.id, { recitation: e.target.value })}
                              className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={d.homework}
                              onChange={(e) => updateDraft(stu.id, { homework: e.target.value })}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                            >
                              <option value="مكتمل">مكتمل</option>
                              <option value="ناقص">ناقص</option>
                              <option value="لم يحل">لم يحل</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={d.performance}
                              onChange={(e) =>
                                updateDraft(stu.id, { performance: Number(e.target.value) })
                              }
                              className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={d.notes}
                                onChange={(e) => updateDraft(stu.id, { notes: e.target.value })}
                                placeholder="ملاحظة..."
                                className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                              />
                              {(d.status === 'absent' || d.status === 'late') && waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 hover:bg-emerald-100"
                                  title="إبلاغ ولي الأمر عبر واتساب"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <QRScannerModal
            open={qrScannerOpen}
            onClose={() => setQrScannerOpen(false)}
            onDetectedCode={handleQrDetected}
          />

          {/* Makeup Session Requests Queue */}
          {makeupRequests.length > 0 && (
            <div ref={makeupSectionRef} className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[#0A192F] dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#C89B3C]" />
                  <span>
                    طلبات الحصص التعويضية للطلاب ({makeupRequests.filter((m) => m.status === 'pending').length} بانتظار الاعتماد)
                  </span>
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {makeupRequests
                  .slice()
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .slice(0, 12)
                  .map((mk) => (
                    <div
                      key={mk.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-[#0A192F] dark:text-white">{mk.studentName}</span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {mk.grade} · تعويض عن {mk.missedDate}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 font-bold">
                        المجموعة المطلوبة: {mk.targetGroupName} {mk.targetSlotSummary ? `(${mk.targetSlotSummary})` : ''}
                      </div>
                      {mk.reason && <div className="text-[11px] text-slate-500">السبب: {mk.reason}</div>}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {mk.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={busyMakeupId === mk.id}
                              onClick={async () => {
                                setBusyMakeupId(mk.id);
                                try {
                                  await updateMakeupRequestStatus(mk, 'approved');
                                  notify('success', `تمت الموافقة على حصة تعويضية للطالب ${mk.studentName}.`);
                                  await onRefresh();
                                } finally {
                                  setBusyMakeupId(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold"
                            >
                              موافقة بالموعد
                            </button>
                            <button
                              type="button"
                              disabled={busyMakeupId === mk.id}
                              onClick={async () => {
                                setBusyMakeupId(mk.id);
                                try {
                                  await updateMakeupRequestStatus(mk, 'rejected');
                                  notify('info', 'تم رفض الطلب.');
                                  await onRefresh();
                                } finally {
                                  setBusyMakeupId(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 font-bold"
                            >
                              رفض
                            </button>
                          </>
                        )}
                        {(mk.status === 'pending' || mk.status === 'approved') && (
                          <button
                            type="button"
                            disabled={busyMakeupId === mk.id}
                            onClick={async () => {
                              setBusyMakeupId(mk.id);
                              try {
                                await updateMakeupRequestStatus(mk, 'attended');
                                notify('success', `تم تسجيل حضور التعويض تلقائياً للطالب ${mk.studentName}!`);
                                await onRefresh();
                              } finally {
                                setBusyMakeupId(null);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            حضر وتم تسجيل الحضور ✓
                          </button>
                        )}
                        {mk.status === 'attended' && (
                          <span className="font-black text-emerald-700 dark:text-emerald-400">
                            تم التعويض وتسجيل الحضور ✓
                          </span>
                        )}
                        {mk.status === 'rejected' && (
                          <span className="font-black text-rose-600">تم الرفض</span>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Attendance Reports */}
          <div ref={reportsSectionRef} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-bold">تقارير الحضور ({filteredAttendanceReport.length} سجل)</h3>
              <div className="flex items-center gap-2 no-print">
                <select
                  value={reportScope}
                  onChange={(e) => setReportScope(e.target.value as 'daily' | 'weekly' | 'monthly')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                >
                  <option value="daily">تقرير يومي</option>
                  <option value="weekly">تقرير أسبوعي</option>
                  <option value="monthly">تقرير شهري</option>
                </select>
                <button
                  type="button"
                  onClick={exportAttendanceCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>تصدير CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">التاريخ</th>
                    <th className="py-2 px-3">الطالب</th>
                    <th className="py-2 px-3">الدرس</th>
                    <th className="py-2 px-3">الحالة</th>
                    <th className="py-2 px-3">التسميع والواجب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAttendanceReport.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 px-3 font-mono">{r.date}</td>
                      <td className="py-2 px-3 font-semibold">{r.studentName}</td>
                      <td className="py-2 px-3">{r.lessonTitle}</td>
                      <td className="py-2 px-3">
                        {r.status === 'present'
                          ? 'حاضر'
                          : r.status === 'absent'
                          ? 'غائب'
                          : r.status === 'late'
                          ? `متأخر (${r.lateMinutes} د)`
                          : 'مستأذن'}
                      </td>
                      <td className="py-2 px-3">
                        تسميع: {r.recitation} · واجب: {r.homework} · ({r.performance}/10)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2B: HALL BOOKINGS & QR TICKETS */}
      {subTab === 'halls' && (
        <HallBookingsPanel
          settings={settings}
          students={students}
          groups={groups}
          hallBookings={hallBookings}
          hallSeatCounts={hallSeatCounts}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {/* TAB 3: EVALUATIONS */}
      {subTab === 'evaluations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveEvaluation}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <Star className="w-4 h-4 text-[#C89B3C]" />
              <span>إضافة تقييم ومتابعة تعليمية</span>
            </h3>

            <div>
              <label className="block text-xs font-semibold mb-1">الطالب *</label>
              <select
                required
                value={evalStudentId}
                onChange={(e) => setEvalStudentId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">اختر طالباً...</option>
                {students
                  .filter((s) => !s.isArchived)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} — {s.grade}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">التاريخ</label>
                <input
                  type="date"
                  value={evalDate}
                  onChange={(e) => setEvalDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المستوى العام</label>
                <select
                  value={evalLevel}
                  onChange={(e) => setEvalLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="ممتاز">ممتاز</option>
                  <option value="جيد جداً">جيد جداً</option>
                  <option value="جيد">جيد</option>
                  <option value="يحتاج متابعة">يحتاج متابعة</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div>
                <label className="block mb-1">المشاركة /10</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={participation}
                  onChange={(e) => setParticipation(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block mb-1">التسميع /10</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={recitationLevel}
                  onChange={(e) => setRecitationLevel(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block mb-1">الواجبات /10</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={homeworkPerf}
                  onChange={(e) => setHomeworkPerf(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block mb-1">الاختبار القصير</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={quizScore}
                  onChange={(e) => setQuizScore(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">نقاط القوة</label>
              <input
                type="text"
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">جوانب تحتاج إلى متابعة (للمدرس)</label>
              <input
                type="text"
                value={needsFollowUp}
                onChange={(e) => setNeedsFollowUp(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">ملخص مناسب يظهر لولي الأمر</label>
              <textarea
                rows={2}
                value={parentVisibleNote}
                onChange={(e) => setParentVisibleNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-2.5 text-sm font-semibold"
            >
              حفظ التقييم في ملف الطالب
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
            <h3 className="text-base font-display font-bold mb-4">
              سجل التقييمات الأخيرة ({evaluations.length})
            </h3>
            {evaluations.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">لم يتم تسجيل تقييمات بعد.</p>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {evaluations.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {ev.studentName}
                      </span>
                      <span className="font-mono text-slate-500">{ev.date}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                      المستوى: <strong>{ev.level}</strong> · مشاركة: {ev.participation}/10 · تسميع:{' '}
                      {ev.recitationLevel}/10 · واجب: {ev.homeworkPerformance}/10 · اختبار قصير:{' '}
                      {ev.quizScore}
                    </p>
                    {ev.strengths && <p className="text-emerald-700 dark:text-emerald-400">نقاط القوة: {ev.strengths}</p>}
                    {ev.parentVisibleNote && (
                      <p className="text-slate-500">ملاحظة ولي الأمر: {ev.parentVisibleNote}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Schedule Slot Modal */}
      {slotModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl">
            <h3 className="text-lg font-display font-bold mb-4">
              {editingSlot ? 'تعديل موعد الحصة' : 'إضافة حصة إلى الجدول الأسبوعي'}
            </h3>
            <form onSubmit={handleSaveSlot} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">اليوم</label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value as (typeof DAYS_OF_WEEK)[number])}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المجموعة</label>
                <select
                  value={slotGroupId}
                  onChange={(e) => setSlotGroupId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">من الساعة</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">إلى الساعة</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ملاحظات الحصة</label>
                <input
                  type="text"
                  value={slotNotes}
                  onChange={(e) => setSlotNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSlotModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-sm font-semibold"
                >
                  حفظ الموعد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Conflict Warning Modal */}
      <ConfirmModal
        open={Boolean(conflictPrompt)}
        title="تنبيه: تعارض في مواعيد الجدول!"
        message={`يوجد تعارض يوم ${conflictPrompt?.conflicting.dayOfWeek} مع حصة "${conflictPrompt?.conflicting.groupName}" (${conflictPrompt?.conflicting.startTime} - ${conflictPrompt?.conflicting.endTime}). هل توافق صراحةً على حفظ الموعد المتعارض؟`}
        confirmLabel="موافق، احفظ رغم التعارض"
        onCancel={() => setConflictPrompt(null)}
        onConfirm={async () => {
          if (!conflictPrompt) return;
          await saveScheduleSlot(conflictPrompt.pendingSlot);
          notify('info', 'تم حفظ الموعد بعد الموافقة على التعارض.');
          setConflictPrompt(null);
          setSlotModalOpen(false);
          await onRefresh();
        }}
      />

      {/* Quick 5-Question Classroom Projector Modal */}
      {quickQuizOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto no-print">
          <div className="w-full max-w-2xl rounded-2xl border-2 border-[#D4AF37] bg-white dark:bg-[#0D1B30] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-display font-bold text-[#0A192F] dark:text-[#FDE68A]">
                  اختبار الحصة السريع — {quickSessionPrep.group?.name || 'المجموعة'}
                </h3>
                <p className="text-xs text-slate-500">
                  {lessonTitle || 'مراجعة سريعة قبل بدء الشرح'} · اضغط على أي سؤال لإظهار الإجابة للطلاب
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickQuizOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>

            {quickSessionPrep.quickFiveQuestions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                <p>لا توجد أسئلة مطابقة لهذا الصف والمادة في بنك الأسئلة بعد.</p>
                {onNavigateToSection && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickQuizOpen(false);
                      onNavigateToSection('exams', 'factory');
                    }}
                    className="rounded-xl bg-[#0A192F] text-[#FDE68A] px-4 py-2 font-bold"
                  >
                    إنشاء أسئلة سريعة الآن
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3 max-h-[65vh] overflow-y-auto">
                {quickSessionPrep.quickFiveQuestions.map((q, idx) => {
                  const revealed = Boolean(quickQuizRevealMap[q.id]);
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                          <span className="text-[#C89B3C] ml-1.5 tabular-nums">{idx + 1}.</span>
                          {q.prompt}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setQuickQuizRevealMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="shrink-0 rounded-lg border border-[#C89B3C]/60 px-2.5 py-1 text-[11px] font-bold text-[#0A192F] dark:text-[#FDE68A] whitespace-nowrap"
                        >
                          {revealed ? 'إخفاء الإجابة' : 'إظهار الإجابة'}
                        </button>
                      </div>
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs pt-1">
                          {q.options.map((opt, oi) => (
                            <div
                              key={oi}
                              className={`rounded-lg border px-3 py-1.5 ${
                                revealed && opt === q.correctAnswer
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 font-bold text-emerald-800 dark:text-emerald-200'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]'
                              }`}
                            >
                              {opt}
                            </div>
                          ))}
                        </div>
                      )}
                      {revealed && (
                        <div className="pt-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          الإجابة الصحيحة: {q.correctAnswer}
                          {q.explanation && (
                            <p className="font-normal text-slate-600 dark:text-slate-300 mt-0.5">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ThursdayDigestModal
        open={thursdayDigestOpen}
        onClose={() => setThursdayDigestOpen(false)}
        groups={groups}
        students={students}
        attendance={attendance}
        attempts={attempts}
        teacherName={settings?.teacherName}
        notify={notify}
      />

      <GroupPrintSheetModal
        open={groupPrintOpen}
        onClose={() => setGroupPrintOpen(false)}
        groups={groups}
        students={students}
        attendance={attendance}
        payments={payments}
        teacherName={settings?.teacherName}
      />

      <ClassOpeningModal
        open={classOpeningOpen}
        onClose={() => setClassOpeningOpen(false)}
        defaultLessonTitle={lessonTitle || quickSessionPrep.group?.name || 'درس اليوم'}
        questionBank={questionBank}
        attempts={attempts}
        students={students}
        teacherName={settings?.teacherName}
      />

      <EndSessionSummaryModal
        open={endSessionOpen}
        onClose={() => setEndSessionOpen(false)}
        group={quickSessionPrep.group || null}
        dateIso={attDate}
        lessonTitle={lessonTitle}
        groupStudents={activeStudentsInGroup}
        savedAttendance={attendance}
        draftStatuses={attDrafts}
        scheduleSlots={quickSessionPrep.groupSlots}
        teacherName={settings?.teacherName}
        notify={notify}
      />
    </div>
  );
};
