import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  Printer,
  Search,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AssistantGeneratedArtifact,
  AttendanceRecord,
  DashboardTask,
  DashboardWorkspaceTab,
  Evaluation,
  Exam,
  ExamAttempt,
  Group,
  GroupLeaderboardEntry,
  HomeworkSubmission,
  LibraryItem,
  LiveQuizSessionSummary,
  Payment,
  PointReward,
  QuestionBankItem,
  RemedialAssignment,
  ScheduleSlot,
  Student,
  StudentAchievementState,
} from '../../types';
import { DAYS_OF_WEEK } from '../../types';
import { getStudentConsecutiveAbsences, makeId } from '../../services/platformService';
import {
  artifactToCsv,
  artifactToWordHtml,
  generateLocalReportArtifact,
  type AssistantPlatformContext,
} from '../../services/assistantEngine';
import { loadAssistantArtifacts, loadLocalDraft } from '../../lib/offlineSync';
import type { NavSection } from '../DashboardView';

const WORKSPACE_TABS_KEY = 'mr_aboo_workspace_tabs_v1';

function parseTimeMin(hhmm: string): number {
  const [h, m] = (hhmm || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function downloadTextBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- §5 Student Follow-up Region ----------

export interface StudentFollowupProps {
  students: Student[];
  groups: Group[];
  attendance: AttendanceRecord[];
  evaluations: Evaluation[];
  attempts: ExamAttempt[];
  homeworkSubmissions: HomeworkSubmission[];
  onNavigate: (section: NavSection, subAction?: string) => void;
}

export const StudentFollowupRegion: React.FC<StudentFollowupProps> = ({
  students,
  groups,
  attendance,
  evaluations,
  attempts,
  homeworkSubmissions,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'new' | 'absences' | 'attention' | 'unrecorded' | 'evaluations'>('new');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  const activeStudents = useMemo(() => students.filter((s) => !s.isArchived), [students]);
  const weekAgoIso = useMemo(() => new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10), []);
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const newStudents = useMemo(
    () =>
      activeStudents
        .filter((s) => (s.enrolledAt || s.createdAt || '').slice(0, 10) >= weekAgoIso)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [activeStudents, weekAgoIso]
  );

  const frequentAbsenceStudents = useMemo(() => {
    const results: Array<{ student: Student; consecutiveMax: number; totalAbsent: number }> = [];
    for (const st of activeStudents) {
      let maxStreak = 0;
      for (const gid of st.groupIds) {
        const streak = getStudentConsecutiveAbsences(st.id, gid, attendance).length;
        if (streak > maxStreak) maxStreak = streak;
      }
      const totalAbsent = attendance.filter((a) => a.studentId === st.id && a.status === 'absent').length;
      if (maxStreak >= 2 || totalAbsent >= 3) {
        results.push({ student: st, consecutiveMax: maxStreak, totalAbsent });
      }
    }
    return results.sort((a, b) => b.consecutiveMax - a.consecutiveMax || b.totalAbsent - a.totalAbsent);
  }, [activeStudents, attendance]);

  const studentsNeedingAttention = useMemo(() => {
    const results: Array<{ student: Student; reason: string; avgExamPct: number | null }> = [];
    for (const st of activeStudents) {
      const stuAtts = attempts.filter((a) => a.studentId === st.id && a.status !== 'in_progress' && (a.maxScore || 0) > 0);
      const avgExamPct =
        stuAtts.length > 0
          ? Math.round(
              stuAtts.reduce(
                (acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100,
                0
              ) / stuAtts.length
            )
          : null;
      const flaggedEval = evaluations.find(
        (ev) => ev.studentId === st.id && (ev.needsFollowUp || ev.quizScore < 5)
      );
      const highAbs = frequentAbsenceStudents.find((x) => x.student.id === st.id);
      if (flaggedEval || (avgExamPct !== null && avgExamPct < 60) || highAbs) {
        const parts: string[] = [];
        if (highAbs) parts.push(`غياب متكرر (${highAbs.totalAbsent})`);
        if (avgExamPct !== null && avgExamPct < 60) parts.push(`متوسط امتحانات ${avgExamPct}%`);
        if (flaggedEval) parts.push('ملاحظة تقييم مسجلة');
        results.push({ student: st, reason: parts.join(' · '), avgExamPct });
      }
    }
    return results;
  }, [activeStudents, attempts, evaluations, frequentAbsenceStudents]);

  // Strictly observational: "unrecorded" means today attendance exists with empty recitation or empty homework (never marks unrecorded as failure!)
  const unrecordedTodayItems = useMemo(() => {
    const todayPresent = attendance.filter(
      (a) => a.date === todayIso && (a.status === 'present' || a.status === 'late')
    );
    return todayPresent
      .filter((a) => !a.recitation?.trim() || !a.homework?.trim())
      .map((a) => ({
        record: a,
        student: activeStudents.find((s) => s.id === a.studentId),
        missingRecitation: !a.recitation?.trim(),
        missingHomework: !a.homework?.trim(),
      }))
      .filter((x) => Boolean(x.student));
  }, [attendance, todayIso, activeStudents]);

  const latestEvaluations = useMemo(
    () =>
      [...evaluations]
        .sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''))
        .slice(0, 8),
    [evaluations]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return activeStudents
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.grade.toLowerCase().includes(q) ||
          (s.studentPhone || '').includes(q) ||
          s.parentPhone.includes(q)
      )
      .slice(0, 8);
  }, [activeStudents, searchQuery]);

  const studentSummaryStats = useMemo(() => {
    if (!selectedStudent) return null;
    const stuAtt = attendance.filter((a) => a.studentId === selectedStudent.id);
    const present = stuAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
    const absent = stuAtt.filter((a) => a.status === 'absent').length;
    const recRecorded = stuAtt.filter((a) => Boolean(a.recitation?.trim())).length;
    const hwRecorded = stuAtt.filter((a) => Boolean(a.homework?.trim())).length;
    const stuAtts = attempts.filter(
      (a) => a.studentId === selectedStudent.id && a.status !== 'in_progress' && (a.maxScore || 0) > 0
    );
    const avgPct =
      stuAtts.length > 0
        ? Math.round(
            stuAtts.reduce(
              (acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100,
              0
            ) / stuAtts.length
          )
        : null;
    const stuEvals = evaluations.filter((e) => e.studentId === selectedStudent.id).slice(0, 4);
    const stuHws = homeworkSubmissions.filter((h) => h.studentId === selectedStudent.id).length;
    const stuGroups = groups.filter((g) => selectedStudent.groupIds.includes(g.id));
    return { present, absent, recRecorded, hwRecorded, avgPct, examCount: stuAtts.length, stuEvals, stuHws, stuGroups };
  }, [selectedStudent, attendance, attempts, evaluations, homeworkSubmissions, groups]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#C89B3C]" />
            <span>متابعة الطلاب السريعة</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            مؤشرات موضوعية للحضور والتسميع والواجبات والنتائج بدون أحكام مسبقة على البيانات غير المرصودة
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث سريع عن طالب بالاسم أو الهاتف..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 pr-8 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#C89B3C] outline-none"
          />
        </div>
      </div>

      {searchQuery.trim() !== '' && (
        <div className="rounded-xl border border-[#C89B3C]/40 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1.5">
          <p className="text-[11px] font-bold text-[#C89B3C]">
            نتائج البحث الفوري ({searchMatches.length})
          </p>
          {searchMatches.length === 0 ? (
            <p className="text-xs text-slate-500">لا يوجد طالب مطابق لعبارة البحث.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {searchMatches.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStudent(st)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 text-right hover:border-[#C89B3C] min-h-[40px]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{st.fullName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{st.grade} · {st.system}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#C89B3C] shrink-0">عرض الملف</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-xs">
        {(
          [
            { id: 'new', label: `طلاب جدد (${newStudents.length})` },
            { id: 'absences', label: `غياب متكرر (${frequentAbsenceStudents.length})` },
            { id: 'attention', label: `بحاجة لمتابعة (${studentsNeedingAttention.length})` },
            { id: 'unrecorded', label: `تسميع/واجب غير مسجل اليوم (${unrecordedTodayItems.length})` },
            { id: 'evaluations', label: `أحدث التقييمات (${latestEvaluations.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3 py-1.5 font-semibold transition-colors min-h-[36px] ${
              tab === item.id
                ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C] dark:text-[#0A192F]'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {tab === 'new' &&
          (newStudents.length === 0 ? (
            <p className="py-6 text-center text-slate-500">لا يوجد طلاب مضافون خلال آخر 14 يوماً.</p>
          ) : (
            newStudents.slice(0, 6).map((st) => (
              <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{st.fullName}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {st.grade} · {st.subjects.join('، ')} · التحق {(st.enrolledAt || st.createdAt || '').slice(0, 10)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(st)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] shrink-0"
                >
                  ملف سريع
                </button>
              </div>
            ))
          ))}

        {tab === 'absences' &&
          (frequentAbsenceStudents.length === 0 ? (
            <p className="py-6 text-center text-slate-500">لا توجد حالات غياب متكرر (حصتين متتاليتين أو أكثر) مسجلة.</p>
          ) : (
            frequentAbsenceStudents.slice(0, 6).map((row) => (
              <div key={row.student.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{row.student.fullName}</p>
                  <p className="text-[11px] text-red-600 dark:text-red-400 tabular-nums">
                    غياب متتالي: {row.consecutiveMax} · إجمالي الغياب: {row.totalAbsent} · {row.student.grade}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(row.student)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] shrink-0"
                >
                  متابعة
                </button>
              </div>
            ))
          ))}

        {tab === 'attention' &&
          (studentsNeedingAttention.length === 0 ? (
            <p className="py-6 text-center text-slate-500">لا توجد حالات تتطلب متابعة استثنائية وفق السجلات الحالية.</p>
          ) : (
            studentsNeedingAttention.slice(0, 6).map((row) => (
              <div key={row.student.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{row.student.fullName}</p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">{row.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(row.student)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] shrink-0"
                >
                  عرض المؤشرات
                </button>
              </div>
            ))
          ))}

        {tab === 'unrecorded' &&
          (unrecordedTodayItems.length === 0 ? (
            <p className="py-6 text-center text-slate-500">
              لا توجد سجلات حضور اليوم بدون تسميع أو واجب مسجل.
            </p>
          ) : (
            unrecordedTodayItems.slice(0, 6).map((item) => (
              <div key={item.record.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{item.student?.fullName}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.missingRecitation ? 'التسميع: غير مسجل' : `التسميع: ${item.record.recitation}`} ·{' '}
                    {item.missingHomework ? 'الواجب: غير مسجل' : `الواجب: ${item.record.homework}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('schedule_attendance', 'attendance')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] shrink-0"
                >
                  استكمال الرصد
                </button>
              </div>
            ))
          ))}

        {tab === 'evaluations' &&
          (latestEvaluations.length === 0 ? (
            <p className="py-6 text-center text-slate-500">لم تُسجل تقييمات بعد.</p>
          ) : (
            latestEvaluations.map((ev) => {
              const st = activeStudents.find((s) => s.id === ev.studentId);
              return (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {st?.fullName || ev.studentName || ev.studentId} · {ev.level}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      التفاعل: {ev.participation}/10 · التسميع: {ev.recitationLevel}/10 · التقييم: {ev.quizScore}/10 · {ev.date}
                    </p>
                  </div>
                  {st && (
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(st)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] shrink-0"
                    >
                      ملف الطالب
                    </button>
                  )}
                </div>
              );
            })
          ))}
      </div>

      {/* Student Quick Profile Modal */}
      {selectedStudent && studentSummaryStats && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h4 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  {selectedStudent.fullName}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedStudent.stage} · {selectedStudent.grade} · {selectedStudent.system}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <span className="text-slate-500 block">الحضور / الغياب</span>
                <strong className="text-sm text-slate-900 dark:text-white">
                  {studentSummaryStats.present} / {studentSummaryStats.absent}
                </strong>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <span className="text-slate-500 block">سجلات التسميع</span>
                <strong className="text-sm text-slate-900 dark:text-white">
                  {studentSummaryStats.recRecorded} مسجل
                </strong>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <span className="text-slate-500 block">سجلات الواجب</span>
                <strong className="text-sm text-slate-900 dark:text-white">
                  {studentSummaryStats.hwRecorded + studentSummaryStats.stuHws} مسجل
                </strong>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <span className="text-slate-500 block">متوسط الامتحانات</span>
                <strong className="text-sm text-slate-900 dark:text-white">
                  {studentSummaryStats.avgPct !== null ? `${studentSummaryStats.avgPct}%` : 'لم يختبر بعد'}
                </strong>
              </div>
            </div>

            <div className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300">
              <p>
                <strong>المجموعات:</strong>{' '}
                {studentSummaryStats.stuGroups.length > 0
                  ? studentSummaryStats.stuGroups.map((g) => g.name).join('، ')
                  : 'غير مضاف لمجموعة'}
              </p>
              <p>
                <strong>ولي الأمر:</strong> {selectedStudent.parentName || 'غير مسجل'} ·{' '}
                <span className="font-mono tabular-nums">{selectedStudent.parentPhone || '—'}</span>
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedStudent(null);
                  onNavigate('students');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold"
              >
                <span>فتح الملف الكامل</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------- §16 Smart Calendar Region ----------

export interface SmartCalendarProps {
  schedule: ScheduleSlot[];
  exams: Exam[];
  remedialAssignments: RemedialAssignment[];
  tasks: DashboardTask[];
  onNavigate: (section: NavSection, subAction?: string) => void;
}

export const SmartCalendarRegion: React.FC<SmartCalendarProps> = ({
  schedule,
  exams,
  remedialAssignments,
  tasks,
  onNavigate,
}) => {
  const [calMode, setCalMode] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const today = useMemo(() => new Date(), []);
  const todayIso = today.toISOString().slice(0, 10);

  const dayMap: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الإثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  const todayArabicDay = dayMap[today.getDay()] || DAYS_OF_WEEK[0];

  const conflictingSlotIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < schedule.length; i++) {
      for (let j = i + 1; j < schedule.length; j++) {
        const a = schedule[i];
        const b = schedule[j];
        if (a.dayOfWeek !== b.dayOfWeek) continue;
        const as = parseTimeMin(a.startTime);
        const ae = parseTimeMin(a.endTime);
        const bs = parseTimeMin(b.startTime);
        const be = parseTimeMin(b.endTime);
        if (as >= 0 && ae >= 0 && bs >= 0 && be >= 0 && as < be && bs < ae) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [schedule]);

  const monthDatedEvents = useMemo(() => {
    const list: Array<{
      id: string;
      date: string;
      kind: string;
      title: string;
      target: NavSection;
      sub?: string;
    }> = [];

    exams.forEach((ex) => {
      const d = (ex.startAt || ex.createdAt || '').slice(0, 10);
      if (d) {
        list.push({
          id: `cex_${ex.id}`,
          date: d,
          kind: ex.published ? 'امتحان مجدول' : 'مسودة امتحان',
          title: ex.title,
          target: 'exams',
          sub: 'exams',
        });
      }
    });

    remedialAssignments
      .filter((r) => r.status === 'assigned')
      .forEach((rem) => {
        const d = (rem.createdAt || '').slice(0, 10);
        if (d) {
          list.push({
            id: `crem_${rem.id}`,
            date: d,
            kind: 'تعيين علاجي',
            title: `${rem.studentName || rem.studentId} · ${rem.title || rem.subject}`,
            target: 'results',
          });
        }
      });

    tasks
      .filter((t) => t.status === 'open' && t.dueDate)
      .forEach((t) => {
        list.push({
          id: `ctask_${t.id}`,
          date: (t.dueDate || '').slice(0, 10),
          kind: 'مهمة معلم',
          title: t.title,
          target: (t.targetSection as NavSection) || 'dashboard',
          sub: t.subAction,
        });
      });

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [exams, remedialAssignments, tasks]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#C89B3C]" />
            <span>التقويم الذكي والمواعيد</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            الحصص المجدولة ({schedule.length}) · الامتحانات ({exams.length}) · المهام المؤرخة ({tasks.filter((t) => t.dueDate && t.status === 'open').length})
            {conflictingSlotIds.size > 0 && ` · تعارضات: ${conflictingSlotIds.size}`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs">
          {(
            [
              { id: 'daily', label: 'يومي' },
              { id: 'weekly', label: 'أسبوعي' },
              { id: 'monthly', label: 'شهري وتواريخ' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setCalMode(mode.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                calMode === mode.id
                  ? 'bg-white dark:bg-[#0D1B30] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {calMode === 'daily' && (
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>جدول اليوم ({todayArabicDay} · {todayIso})</span>
            <button
              type="button"
              onClick={() => onNavigate('schedule_attendance')}
              className="text-[#C89B3C] font-semibold hover:underline"
            >
              تعديل الجدول
            </button>
          </div>
          {schedule.filter((s) => s.dayOfWeek === todayArabicDay).length === 0 ? (
            <p className="py-6 text-center text-slate-500">لا توجد حصص مجدولة لليوم.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {schedule
                .filter((s) => s.dayOfWeek === todayArabicDay)
                .sort((a, b) => a.startTime.localeCompare(b.startTime))
                .map((slot) => {
                  const hasConflict = conflictingSlotIds.has(slot.id);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onNavigate('schedule_attendance', 'attendance')}
                      className={`rounded-xl border p-3.5 text-right transition-colors ${
                        hasConflict
                          ? 'border-red-400 bg-red-50/40 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-900 dark:text-white truncate">{slot.groupName}</strong>
                        <span className="font-mono text-[11px] tabular-nums text-[#C89B3C]">
                          {slot.startTime} - {slot.endTime}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {slot.subject} · {slot.grade}
                        {hasConflict ? ' · تعارض وقت!' : ''}
                      </p>
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {calMode === 'weekly' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 text-xs">
          {DAYS_OF_WEEK.map((day) => {
            const daySlots = schedule
              .filter((s) => s.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isToday = day === todayArabicDay;
            return (
              <div
                key={day}
                className={`rounded-xl border p-3 space-y-2 ${
                  isToday
                    ? 'border-[#C89B3C] bg-[#C89B3C]/5'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/20'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                  <span className="font-display font-bold text-slate-900 dark:text-white">{day}</span>
                  <span className="tabular-nums text-[11px] text-slate-500">{daySlots.length}</span>
                </div>
                {daySlots.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-2">بدون حصص</p>
                ) : (
                  <div className="space-y-1.5">
                    {daySlots.map((slot) => {
                      const hasConflict = conflictingSlotIds.has(slot.id);
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => onNavigate('schedule_attendance')}
                          className={`w-full rounded-lg border p-2 text-right transition-colors ${
                            hasConflict
                              ? 'border-red-400 bg-red-50/60 dark:bg-red-950/30'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C]'
                          }`}
                        >
                          <p className="font-bold text-slate-900 dark:text-white truncate">{slot.groupName}</p>
                          <p className="text-[10px] font-mono tabular-nums text-slate-500">
                            {slot.startTime} · {slot.subject}
                          </p>
                          {hasConflict && (
                            <span className="text-[10px] font-bold text-red-600 dark:text-red-400">تعارض وقت</span>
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

      {calMode === 'monthly' && (
        <div className="space-y-2 text-xs">
          {monthDatedEvents.length === 0 ? (
            <p className="py-6 text-center text-slate-500">
              لا توجد امتحانات أو مهام أو تعيينات مرتبطة بتواريخ محددة بعد.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {monthDatedEvents.slice(0, 12).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{ev.title}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {ev.kind} · {ev.date}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(ev.target, ev.sub)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] shrink-0"
                  >
                    فتح
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ---------- §15 Workspace + §17 Recent Files + §18 Achievements + §23 Quick 9 Reports ----------

export interface WorkspaceFilesReportsAchievementsProps {
  assistantContext: AssistantPlatformContext;
  exams: Exam[];
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  groupLeaderboard: GroupLeaderboardEntry[];
  achievementsList: StudentAchievementState[];
  pointRewards: PointReward[];
  remedialAssignments: RemedialAssignment[];
  liveQuizSessions: LiveQuizSessionSummary[];
  teacherName: string;
  animationsEnabled: boolean;
  onNavigate: (section: NavSection, subAction?: string) => void;
}

type QuickReportPresetId =
  | 'daily'
  | 'weekly_absence'
  | 'monthly_finance'
  | 'students_new'
  | 'groups'
  | 'attendance'
  | 'recitation_hw'
  | 'exams_results'
  | 'content_production';

export const WorkspaceFilesReportsAchievementsRegion: React.FC<
  WorkspaceFilesReportsAchievementsProps
> = ({
  assistantContext,
  exams,
  libraryItems,
  questionBank,
  groupLeaderboard,
  achievementsList,
  pointRewards,
  remedialAssignments,
  liveQuizSessions,
  teacherName,
  animationsEnabled,
  onNavigate,
}) => {
  const [workspaceTabs, setWorkspaceTabs] = useState<DashboardWorkspaceTab[]>(() => {
    try {
      const raw = localStorage.getItem(WORKSPACE_TABS_KEY);
      return raw ? (JSON.parse(raw) as DashboardWorkspaceTab[]) : [];
    } catch {
      return [];
    }
  });
  const [artifacts, setArtifacts] = useState<AssistantGeneratedArtifact[]>([]);
  const [previewArtifact, setPreviewArtifact] = useState<AssistantGeneratedArtifact | null>(null);
  const [previewLibraryItem, setPreviewLibraryItem] = useState<LibraryItem | null>(null);
  const [printingReport, setPrintingReport] = useState<AssistantGeneratedArtifact | null>(null);

  useEffect(() => {
    void loadAssistantArtifacts().then(setArtifacts);
    const refresh = () => {
      void loadAssistantArtifacts().then(setArtifacts);
    };
    window.addEventListener('mr-aboo-sync-changed', refresh);
    return () => window.removeEventListener('mr-aboo-sync-changed', refresh);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_TABS_KEY, JSON.stringify(workspaceTabs));
    } catch {
      // ignore
    }
  }, [workspaceTabs]);

  // Open drafts & unreviewed items (§15)
  const openDrafts = useMemo(() => {
    const items: Array<{ id: string; title: string; kind: string; target: NavSection; sub?: string }> = [];
    const draftExams = exams.filter((e) => !e.published);
    draftExams.slice(0, 4).forEach((e) =>
      items.push({
        id: `d_ex_${e.id}`,
        title: `مسودة امتحان: ${e.title}`,
        kind: `${e.subject} · ${e.grade}`,
        target: 'exams',
        sub: 'exams',
      })
    );
    artifacts
      .filter((a) => a.status === 'draft')
      .slice(0, 4)
      .forEach((a) =>
        items.push({
          id: `d_art_${a.id}`,
          title: a.title,
          kind: 'مسودة المساعد الذكي',
          target: a.kind === 'exam' ? 'exams' : 'library',
        })
      );
    const hasLocalExamDraft = loadLocalDraft<unknown>('exam_builder');
    if (hasLocalExamDraft) {
      items.push({
        id: 'd_local_exam',
        title: 'مسودة محفوظة في مصنع الامتحانات',
        kind: 'حفظ تلقائي محلي',
        target: 'exams',
        sub: 'factory',
      });
    }
    return items;
  }, [exams, artifacts]);

  const pinToWorkspace = (tab: Omit<DashboardWorkspaceTab, 'id' | 'updatedAt'>) => {
    setWorkspaceTabs((prev) => {
      const filtered = prev.filter((x) => !(x.title === tab.title && x.targetSection === tab.targetSection));
      return [
        { ...tab, id: makeId('wtab'), updatedAt: new Date().toISOString() },
        ...filtered,
      ].slice(0, 8);
    });
  };

  // §23 — 9 One-Click Real Quick Reports
  const handleRunQuickReport = (preset: QuickReportPresetId) => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    let artifact: AssistantGeneratedArtifact;

    switch (preset) {
      case 'daily':
        artifact = generateLocalReportArtifact('تقرير حضور اليوم', assistantContext);
        break;
      case 'weekly_absence':
        artifact = generateLocalReportArtifact('تقرير الغياب الأسبوعي', assistantContext);
        break;
      case 'monthly_finance':
        artifact = generateLocalReportArtifact('تقرير التحصيل المالي الشهري', assistantContext);
        break;
      case 'students_new':
        artifact = generateLocalReportArtifact('تقرير الطلاب الجدد', assistantContext);
        break;
      case 'attendance':
        artifact = generateLocalReportArtifact('تقرير حضور اليوم', assistantContext);
        break;
      case 'recitation_hw':
        artifact = generateLocalReportArtifact('تقرير متابعة التسميع والواجبات', assistantContext);
        break;
      case 'exams_results':
        artifact = generateLocalReportArtifact('تقرير نتائج الامتحانات', assistantContext);
        break;
      case 'groups': {
        const activeGroups = assistantContext.groups.filter((g) => g.status === 'active');
        artifact = {
          id: makeId('rep'),
          kind: 'report',
          title: `تقرير المجموعات النشطة (${activeGroups.length})`,
          createdAt: now.toISOString(),
          status: 'saved',
          reportMeta: {
            reportType: 'تقرير المجموعات',
            periodLabel: todayIso,
            scopeLabel: 'جميع المجموعات النشطة',
            recordCount: activeGroups.length,
            generatedAt: now.toISOString(),
            totals: [
              { label: 'المجموعات النشطة', value: String(activeGroups.length) },
              {
                label: 'الطلاب النشطون',
                value: String(assistantContext.students.filter((s) => !s.isArchived).length),
              },
            ],
            columns: ['المجموعة', 'المرحلة والصف', 'المادة', 'عدد الطلاب', 'الاشتراك الشهري'],
            rows: activeGroups.map((g) => {
              const count = assistantContext.students.filter(
                (s) => !s.isArchived && s.groupIds.includes(g.id)
              ).length;
              return [g.name, `${g.stage} · ${g.grade}`, g.subject, String(count), `${g.monthlyFee} ج.م`];
            }),
          },
        };
        break;
      }
      case 'content_production': {
        artifact = {
          id: makeId('rep'),
          kind: 'report',
          title: `تقرير إنتاج المحتوى والاختبارات (${todayIso})`,
          createdAt: now.toISOString(),
          status: 'saved',
          reportMeta: {
            reportType: 'تقرير إنتاج المحتوى',
            periodLabel: todayIso,
            scopeLabel: 'المكتبة والامتحانات وبنك الأسئلة',
            recordCount: libraryItems.length + exams.length + questionBank.length,
            generatedAt: now.toISOString(),
            totals: [
              { label: 'ملفات المكتبة', value: String(libraryItems.length) },
              { label: 'الامتحانات', value: String(exams.length) },
              { label: 'بنك الأسئلة', value: String(questionBank.length) },
            ],
            columns: ['النوع', 'العنوان', 'المادة والصف', 'تاريخ الإنشاء'],
            rows: [
              ...exams.slice(0, 15).map((e) => ['امتحان', e.title, `${e.subject} · ${e.grade}`, e.createdAt.slice(0, 10)]),
              ...libraryItems.slice(0, 15).map((l) => [l.contentType || 'محتوى', l.title, `${l.subject} · ${l.grade}`, l.createdAt.slice(0, 10)]),
            ],
          },
        };
        break;
      }
    }

    setPreviewArtifact(artifact);
  };

  const handlePrintArtifact = (art: AssistantGeneratedArtifact) => {
    setPrintingReport(art);
    document.body.setAttribute('data-assistant-printing', 'true');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.removeAttribute('data-assistant-printing');
        setPrintingReport(null);
      }, 400);
    }, 100);
  };

  // §17 Recent Files combined from libraryItems & saved assistant artifacts
  const recentFiles = useMemo(() => {
    const list: Array<{
      id: string;
      source: 'library' | 'artifact';
      title: string;
      typeLabel: string;
      meta: string;
      updatedAt: string;
      libItem?: LibraryItem;
      artifactItem?: AssistantGeneratedArtifact;
    }> = [];

    libraryItems.forEach((l) => {
      list.push({
        id: `rf_lib_${l.id}`,
        source: 'library',
        title: l.title,
        typeLabel: l.contentType || 'ملف مكتبة',
        meta: `${l.subject} · ${l.grade}${l.unit ? ` · ${l.unit}` : ''}`,
        updatedAt: l.createdAt || '',
        libItem: l,
      });
    });

    artifacts.forEach((a) => {
      list.push({
        id: `rf_art_${a.id}`,
        source: 'artifact',
        title: a.title,
        typeLabel:
          a.kind === 'report'
            ? 'تقرير'
            : a.kind === 'exam'
            ? 'امتحان مولد'
            : a.kind === 'worksheet'
            ? 'ورقة عمل'
            : 'مذكرة / ملخص',
        meta: `${a.subject || 'عام'} · ${a.grade || 'كل الصفوف'}`,
        updatedAt: a.createdAt || '',
        artifactItem: a,
      });
    });

    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);
  }, [libraryItems, artifacts]);

  // §18 Real Achievements & Gamification Summary
  const achievementsSummary = useMemo(() => {
    const totalPointsAwarded = pointRewards.reduce((s, r) => s + (Number(r.points) || 0), 0);
    const totalStudentPoints = achievementsList.reduce((s, a) => s + (Number(a.points) || 0), 0);
    const topGroup = [...groupLeaderboard].sort(
      (a, b) => b.averagePoints - a.averagePoints || b.totalPoints - a.totalPoints
    )[0];
    const completedRemedials = remedialAssignments.filter((r) => r.status === 'completed').length;
    return {
      totalPoints: Math.max(totalPointsAwarded, totalStudentPoints),
      topGroup,
      completedRemedials,
      liveQuizzes: liveQuizSessions.length,
      recentRewards: pointRewards.slice(0, 4),
    };
  }, [pointRewards, achievementsList, groupLeaderboard, remedialAssignments, liveQuizSessions]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* §15 Personal Workspace & Drafts */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#C89B3C]" />
              <span>مساحة العمل والمسودات المفتوحة</span>
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">{openDrafts.length} مسودة</span>
          </div>

          {workspaceTabs.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-[#C89B3C]">تبويبات العمل المثبتة</p>
              <div className="flex flex-wrap gap-1.5">
                {workspaceTabs.map((wtab) => (
                  <div
                    key={wtab.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 px-2.5 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate(wtab.targetSection as NavSection, wtab.subAction)}
                      className="font-semibold text-slate-800 dark:text-slate-100 hover:text-[#C89B3C] truncate max-w-[160px]"
                    >
                      {wtab.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkspaceTabs((p) => p.filter((x) => x.id !== wtab.id))}
                      className="text-slate-400 hover:text-red-500"
                      aria-label="إغلاق التبويب"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {openDrafts.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">
              لا توجد مسودات غير مكتملة حالياً. يمكنك فتح أي امتحان أو ملف وتثبيته هنا للرجوع السريع.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {openDrafts.map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{d.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{d.kind}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        pinToWorkspace({
                          title: d.title,
                          kind: 'exam',
                          targetSection: d.target,
                          subAction: d.sub,
                        })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:border-[#C89B3C]"
                    >
                      تثبيت
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(d.target, d.sub)}
                      className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-2.5 py-1 text-[11px] font-bold"
                    >
                      متابعة
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* §17 Recent Files Center */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#C89B3C]" />
              <span>مركز الملفات الأخيرة والمذكرات</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-semibold text-[#C89B3C] hover:underline"
            >
              فتح المكتبة
            </button>
          </div>

          {recentFiles.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              لم يتم رفع أو إنشاء ملفات أو مذكرات في المكتبة بعد.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {recentFiles.map((f) => (
                <div key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{f.title}</p>
                    <p className="text-[11px] text-slate-500 truncate tabular-nums">
                      {f.typeLabel} · {f.meta} · {f.updatedAt.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (f.artifactItem) setPreviewArtifact(f.artifactItem);
                        else if (f.libItem) setPreviewLibraryItem(f.libItem);
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:border-[#C89B3C]"
                    >
                      معاينة
                    </button>
                    {f.artifactItem && (
                      <button
                        type="button"
                        onClick={() => handlePrintArtifact(f.artifactItem!)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 hover:border-[#C89B3C]"
                        title="طباعة"
                        aria-label="طباعة"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* §23 Quick Reports Launcher (9 One-Click Reports) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#C89B3C]" />
              <span>التقارير السريعة بضغطة واحدة (9 تقارير حقيقية)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              توليد فوري من السجلات الفعلية مع المعاينة والتصدير إلى Excel (CSV) وWord والطباعة A4
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="text-xs font-semibold text-[#C89B3C] hover:underline"
          >
            محلل النتائج الكامل
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 text-xs">
          {(
            [
              { id: 'daily', label: 'تقرير يومي' },
              { id: 'weekly_absence', label: 'الغياب الأسبوعي' },
              { id: 'monthly_finance', label: 'التقرير الشهري' },
              { id: 'students_new', label: 'تقرير الطلاب' },
              { id: 'groups', label: 'المجموعات' },
              { id: 'attendance', label: 'الحضور اليومي' },
              { id: 'recitation_hw', label: 'التسميع والواجبات' },
              { id: 'exams_results', label: 'نتائج الامتحانات' },
              { id: 'content_production', label: 'إنتاج المحتوى' },
            ] as Array<{ id: QuickReportPresetId; label: string }>
          ).map((rep) => (
            <button
              key={rep.id}
              type="button"
              onClick={() => handleRunQuickReport(rep.id)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:border-[#C89B3C] hover:bg-[#C89B3C]/5 px-2.5 py-2.5 font-bold text-slate-800 dark:text-slate-100 text-center transition-colors min-h-[44px]"
            >
              {rep.label}
            </button>
          ))}
        </div>
      </div>

      {/* §18 Achievements & Gamification Hub */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className={`w-4 h-4 text-[#C89B3C] ${animationsEnabled ? 'transition-transform hover:scale-110' : ''}`} />
              <span>مركز الإنجازات والتحفيز</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              إحصاءات حقيقية للنقاط والمجموعات المتصدرة والخطط العلاجية والمسابقات المباشرة
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('students', 'excellence')}
            className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3.5 py-2 text-xs font-bold"
          >
            لوحة التميز والمكافآت
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <span className="text-slate-500 block">إجمالي نقاط التحفيز</span>
            <strong className="text-xl font-display text-slate-900 dark:text-white mt-1 block">
              {achievementsSummary.totalPoints.toLocaleString('ar-EG')}
            </strong>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <span className="text-slate-500 block">المجموعة المتصدرة</span>
            <strong className="text-sm font-display text-[#C89B3C] mt-1 block truncate">
              {achievementsSummary.topGroup ? achievementsSummary.topGroup.groupName : 'لم تُسجل نقاط بعد'}
            </strong>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <span className="text-slate-500 block">خطط علاجية مكتملة</span>
            <strong className="text-xl font-display text-slate-900 dark:text-white mt-1 block">
              {achievementsSummary.completedRemedials}
            </strong>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <span className="text-slate-500 block">جلسات تحدي مباشر</span>
            <strong className="text-xl font-display text-slate-900 dark:text-white mt-1 block">
              {achievementsSummary.liveQuizzes}
            </strong>
          </div>
        </div>

        {achievementsSummary.recentRewards.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <Award className="w-4 h-4 text-[#C89B3C] shrink-0" />
            <span className="font-bold text-slate-700 dark:text-slate-200">أحدث المكافآت:</span>
            {achievementsSummary.recentRewards.map((r) => (
              <span key={r.id} className="text-slate-600 dark:text-slate-300 tabular-nums">
                {r.studentName} (+{r.points} {r.reasonLabel})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Artifact / Report Preview Modal */}
      {previewArtifact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setPreviewArtifact(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#0A192F] text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="font-display font-bold text-sm sm:text-base">{previewArtifact.title}</h4>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  {previewArtifact.reportMeta
                    ? `${previewArtifact.reportMeta.periodLabel} · ${previewArtifact.reportMeta.recordCount} سجل`
                    : previewArtifact.createdAt.slice(0, 10)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewArtifact(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {previewArtifact.reportMeta ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                    {previewArtifact.reportMeta.totals.map((tot) => (
                      <div key={tot.label} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <span className="text-slate-500 block">{tot.label}</span>
                        <strong className="text-sm text-slate-900 dark:text-white">{tot.value}</strong>
                      </div>
                    ))}
                  </div>

                  {previewArtifact.reportMeta.rows.length === 0 ? (
                    <p className="py-8 text-center text-slate-500">
                      لا توجد سجلات مطابقة لهذا التقرير في الوقت الحالي (0 سجل).
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-right">
                        <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                          <tr>
                            {previewArtifact.reportMeta.columns.map((c) => (
                              <th key={c} className="px-3 py-2 font-bold whitespace-nowrap">{c}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                          {previewArtifact.reportMeta.rows.slice(0, 40).map((row, idx) => (
                            <tr key={idx}>
                              {row.map((cell, ci) => (
                                <td key={ci} className="px-3 py-2">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <div className="whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-200">
                  {previewArtifact.summaryMarkdown ||
                    (previewArtifact.examData?.questions
                      ? previewArtifact.examData.questions
                          .map((q, i) => `${i + 1}. ${q.prompt}`)
                          .join('\n\n')
                      : 'لا توجد معاينة نصية متاحة.')}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
              {previewArtifact.reportMeta && (
                <button
                  type="button"
                  onClick={() =>
                    downloadTextBlob(
                      `report_${Date.now()}.csv`,
                      artifactToCsv(previewArtifact),
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:border-[#C89B3C]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير Excel (CSV)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadTextBlob(
                    `document_${Date.now()}.doc`,
                    artifactToWordHtml(previewArtifact, teacherName),
                    'application/msword;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:border-[#C89B3C]"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>تنزيل Word</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintArtifact(previewArtifact)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة A4</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Library Item Quick Preview Modal */}
      {previewLibraryItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setPreviewLibraryItem(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#0A192F] text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="font-display font-bold text-sm sm:text-base">{previewLibraryItem.title}</h4>
                <p className="text-[11px] text-slate-300">
                  {previewLibraryItem.subject} · {previewLibraryItem.grade}
                  {previewLibraryItem.unit ? ` · ${previewLibraryItem.unit}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLibraryItem(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 text-xs space-y-3">
              {previewLibraryItem.description && (
                <p className="text-slate-600 dark:text-slate-300">{previewLibraryItem.description}</p>
              )}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
                {previewLibraryItem.extractedText || 'لا يوجد نص مستخرج لهذا العنصر — يمكن استكماله من قسم المكتبة.'}
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewLibraryItem(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewLibraryItem(null);
                  onNavigate('library');
                }}
                className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold"
              >
                فتح في المكتبة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Print Only Sheet */}
      {printingReport && (
        <div className="hidden print-only p-6 space-y-4 text-slate-900">
          <div className="border-b-2 border-[#0A192F] pb-3 flex items-center justify-between">
            <div>
              <h1 className="text-lg font-display font-bold">{teacherName}</h1>
              <p className="text-sm font-bold text-[#C89B3C]">{printingReport.title}</p>
            </div>
            <span className="text-xs tabular-nums">{new Date().toLocaleDateString('ar-EG')}</span>
          </div>
          {printingReport.reportMeta && (
            <table className="w-full border-collapse border border-slate-300 text-xs text-right">
              <thead>
                <tr className="bg-slate-100">
                  {printingReport.reportMeta.columns.map((c) => (
                    <th key={c} className="border border-slate-300 px-2 py-1.5 font-bold">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {printingReport.reportMeta.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-slate-300 px-2 py-1.5">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
