import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Save,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  Announcement,
  AttendanceRecord,
  AttendanceStatus,
  Evaluation,
  Group,
  ScheduleSlot,
  Student,
} from '../../types';
import {
  checkAndDispatchConsecutiveAbsenceAlerts,
  makeId,
  saveAttendanceBatch,
  saveEvaluation,
} from '../../services/platformService';
import type { AssistantLocalStatePatch } from '../../services/assistantEngine';
import type { NavSection } from '../DashboardView';

interface LiveSessionModalProps {
  open: boolean;
  onClose: () => void;
  slot: ScheduleSlot | null;
  group: Group | null;
  students: Student[];
  schedule?: ScheduleSlot[];
  existingAttendance: AttendanceRecord[];
  existingEvaluations: Evaluation[];
  announcements: Announcement[];
  onPatchLocalState?: (patch: AssistantLocalStatePatch) => void;
  onRefresh?: () => Promise<void>;
  onNavigate: (section: NavSection, subAction?: string) => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface StudentSessionDraft {
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
  lateMinutes: string;
  recitation: string; // '' means NOT recorded (never assumed negative!)
  homework: string;   // '' means NOT recorded (never assumed undone!)
  quizScore: string;
  notes: string;
}

interface SavedSessionSummary {
  totalSaved: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  recitationRecorded: number;
  homeworkRecorded: number;
  evaluationsSaved: number;
  consecutiveAbsenceAlerts: number;
  savedAt: string;
}

export const LiveSessionModal: React.FC<LiveSessionModalProps> = ({
  open,
  onClose,
  slot,
  group,
  students,
  schedule = [],
  existingAttendance,
  existingEvaluations,
  announcements,
  onPatchLocalState,
  onRefresh,
  onNavigate,
  notify,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const targetGroupId = slot?.groupId || group?.id || '';
  const targetGroupName = slot?.groupName || group?.name || 'حصة مباشرة';
  const [lessonTitle, setLessonTitle] = useState('');
  const [rows, setRows] = useState<StudentSessionDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedSummary, setSavedSummary] = useState<SavedSessionSummary | null>(null);

  const groupStudents = useMemo(
    () =>
      students
        .filter((s) => !s.isArchived && (targetGroupId ? s.groupIds.includes(targetGroupId) : true))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar')),
    [students, targetGroupId]
  );

  useEffect(() => {
    if (!open) return;
    setSavedSummary(null);
    setLessonTitle(slot ? `حصة ${slot.subject} - ${todayIso}` : `متابعة ${targetGroupName}`);
    const initial: StudentSessionDraft[] = groupStudents.map((stu) => {
      const prevAtt = existingAttendance.find(
        (a) => a.studentId === stu.id && a.date === todayIso && a.groupId === targetGroupId
      );
      return {
        studentId: stu.id,
        studentName: stu.fullName,
        status: prevAtt?.status || 'present',
        lateMinutes: prevAtt?.lateMinutes ? String(prevAtt.lateMinutes) : '',
        recitation: prevAtt?.recitation || '',
        homework: prevAtt?.homework || '',
        quizScore: prevAtt?.performance ? String(prevAtt.performance) : '',
        notes: prevAtt?.notes || '',
      };
    });
    setRows(initial);
  }, [open, slot, targetGroupId, targetGroupName, groupStudents, existingAttendance, todayIso]);

  if (!open) return null;

  const updateRow = (studentId: string, patch: Partial<StudentSessionDraft>) => {
    setRows((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, ...patch } : r)));
  };

  const markAllStatus = (status: AttendanceStatus) => {
    setRows((prev) => prev.map((r) => ({ ...r, status })));
  };

  const handleSaveSession = async () => {
    if (rows.length === 0 || saving) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const recordsToSave: AttendanceRecord[] = rows.map((r) => {
        const existing = existingAttendance.find(
          (a) => a.studentId === r.studentId && a.date === todayIso && a.groupId === targetGroupId
        );
        const rec: AttendanceRecord = {
          id: existing?.id || makeId('att'),
          studentId: r.studentId,
          studentName: r.studentName,
          groupId: targetGroupId || 'general',
          date: todayIso,
          lessonTitle: lessonTitle.trim() || undefined,
          status: r.status,
          createdAt: existing?.createdAt || nowIso,
        };
        if (r.status === 'late' && r.lateMinutes.trim()) {
          rec.lateMinutes = Math.max(1, Number(r.lateMinutes) || 0);
        }
        // Strict rule: never save negative recitation/homework if omitted
        if (r.recitation.trim()) {
          rec.recitation = r.recitation.trim();
        }
        if (r.homework.trim()) {
          rec.homework = r.homework.trim();
        }
        if (r.quizScore.trim()) {
          rec.performance = Math.min(10, Math.max(0, Number(r.quizScore) || 0));
        }
        if (r.notes.trim()) {
          rec.notes = r.notes.trim();
        }
        return rec;
      });

      await saveAttendanceBatch(recordsToSave);

      // Save optional quick evaluation records ONLY for students with explicit score/notes
      const evalsSaved: Evaluation[] = [];
      for (const r of rows) {
        const scoreNum = Number(r.quizScore);
        if (!r.quizScore.trim() && !r.notes.trim()) continue;
        const ev: Evaluation = {
          id: makeId('eval'),
          studentId: r.studentId,
          studentName: r.studentName,
          date: todayIso,
          level: scoreNum >= 8 ? 'ممتاز' : scoreNum >= 6 ? 'جيد' : 'يحتاج متابعة',
          participation: Number.isFinite(scoreNum) && r.quizScore.trim() ? scoreNum : 7,
          recitationLevel: r.recitation === 'ممتاز' ? 10 : r.recitation === 'جيد جداً' ? 8 : r.recitation === 'جيد' ? 7 : 0,
          homeworkPerformance: r.homework === 'مكتمل' ? 10 : r.homework === 'ناقص' ? 5 : 0,
          quizScore: Number.isFinite(scoreNum) && r.quizScore.trim() ? scoreNum : 0,
          strengths: r.recitation || r.homework ? `${r.recitation ? `تسميع: ${r.recitation}` : ''} ${r.homework ? `واجب: ${r.homework}` : ''}`.trim() : 'مشاركة داخل الحصة',
          needsFollowUp: r.notes.trim() || (scoreNum > 0 && scoreNum < 5 ? 'يحتاج دعم ومراجعة إضافية' : ''),
          createdAt: nowIso,
        };
        await saveEvaluation(ev);
        evalsSaved.push(ev);
      }

      // Check consecutive absence alerts safely offline/online
      const mergedAtt = [
        ...recordsToSave,
        ...existingAttendance.filter((ex) => !recordsToSave.some((n) => n.id === ex.id)),
      ];
      const absAlertRes = await checkAndDispatchConsecutiveAbsenceAlerts({
        savedRecords: recordsToSave,
        allAttendance: mergedAtt,
        students: groupStudents,
        groups: group ? [group] : [],
        schedule,
        existingAnnouncements: announcements,
      });

      if (onPatchLocalState) {
        onPatchLocalState({
          attendance: mergedAtt,
          evaluations: [...evalsSaved, ...existingEvaluations],
        });
      }
      if (onRefresh) {
        void onRefresh();
      }

      const summary: SavedSessionSummary = {
        totalSaved: recordsToSave.length,
        present: recordsToSave.filter((r) => r.status === 'present').length,
        late: recordsToSave.filter((r) => r.status === 'late').length,
        absent: recordsToSave.filter((r) => r.status === 'absent').length,
        excused: recordsToSave.filter((r) => r.status === 'excused').length,
        recitationRecorded: recordsToSave.filter((r) => Boolean(r.recitation)).length,
        homeworkRecorded: recordsToSave.filter((r) => Boolean(r.homework)).length,
        evaluationsSaved: evalsSaved.length,
        consecutiveAbsenceAlerts: absAlertRes.alerts.length,
        savedAt: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };
      setSavedSummary(summary);
      notify?.('success', `تم حفظ الحصة (${summary.totalSaved} طالب) محلياً بنجاح.`);
    } catch {
      notify?.('error', 'تعذر حفظ سجل الحصة — تحقق من السجل وحاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5 no-print"
      onClick={onClose}
      data-testid="live-session-modal"
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-[#0A192F] text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#D4AF37] font-bold">
              <ClipboardCheck className="w-4 h-4" />
              <span>إدارة الحصة المباشرة</span>
              {slot && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{slot.startTime} - {slot.endTime}</span>
                </>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-display font-bold mt-0.5">{targetGroupName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="إغلاق إدارة الحصة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saved Summary Banner if saved */}
        {savedSummary ? (
          <div className="p-6 space-y-5 overflow-y-auto" data-testid="live-session-saved-summary">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <h4 className="text-base font-display font-bold text-slate-900 dark:text-white">
                      تم حفظ واعتماد بيانات الحصة محلياً ({savedSummary.savedAt})
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      موضوع الحصة: {lessonTitle || targetGroupName}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3">
                  <span className="text-slate-500">حاضر</span>
                  <p className="text-lg font-bold text-emerald-600 mt-0.5">{savedSummary.present}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3">
                  <span className="text-slate-500">متأخر</span>
                  <p className="text-lg font-bold text-amber-600 mt-0.5">{savedSummary.late}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3">
                  <span className="text-slate-500">غائب / معذور</span>
                  <p className="text-lg font-bold text-red-600 mt-0.5">
                    {savedSummary.absent} / {savedSummary.excused}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3">
                  <span className="text-slate-500">تسميع · واجب مسجل</span>
                  <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {savedSummary.recitationRecorded} · {savedSummary.homeworkRecorded}
                  </p>
                </div>
              </div>

              {savedSummary.consecutiveAbsenceAlerts > 0 && (
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  تم رصد {savedSummary.consecutiveAbsenceAlerts} تنبيه غياب متكرر وإضافته لمركز الإشعارات والمتابعة.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSavedSummary(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                تعديل بيانات الحصة
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('schedule_attendance', 'attendance');
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                فتح سجل الحضور الكامل
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-5 py-2 text-xs font-bold"
              >
                العودة للرئيسية
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Session Controls Bar */}
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A192F]/50 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  موضوع الحصة:
                </label>
                <input
                  type="text"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="عنوان الدرس أو المراجعة..."
                  className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => markAllStatus('present')}
                  className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 font-bold whitespace-nowrap"
                >
                  تحديد الكل حاضر ({rows.length})
                </button>
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>التسميع والواجب اختياريان ولا يُفترض نفيهما</span>
                </span>
              </div>
            </div>

            {/* Students Table / Cards */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {rows.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-xs text-slate-500">
                  <Users className="w-8 h-8 mx-auto opacity-40" />
                  <p>لا يوجد طلاب مسجلون داخل هذه المجموعة حالياً.</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('students', 'add');
                    }}
                    className="rounded-lg bg-[#0A192F] text-white px-4 py-2 font-bold"
                  >
                    إضافة طلاب للمجموعة
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rows.map((row, idx) => (
                    <div
                      key={row.studentId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center text-xs"
                    >
                      <div className="lg:col-span-3 flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {idx + 1}.
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {row.studentName}
                        </span>
                      </div>

                      {/* Attendance Status + Late Minutes */}
                      <div className="lg:col-span-3 flex flex-wrap items-center gap-1">
                        {(
                          [
                            { id: 'present', label: 'حاضر' },
                            { id: 'late', label: 'متأخر' },
                            { id: 'absent', label: 'غائب' },
                            { id: 'excused', label: 'بعذر' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => updateRow(row.studentId, { status: st.id })}
                            className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                              row.status === st.id
                                ? st.id === 'present'
                                  ? 'bg-emerald-600 text-white'
                                  : st.id === 'late'
                                  ? 'bg-amber-600 text-white'
                                  : st.id === 'absent'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-slate-600 text-white'
                                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                        {row.status === 'late' && (
                          <div className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <input
                              type="number"
                              min={1}
                              max={180}
                              value={row.lateMinutes}
                              onChange={(e) => updateRow(row.studentId, { lateMinutes: e.target.value })}
                              placeholder="دقائق"
                              className="w-14 h-7 px-1.5 rounded border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0D1B30] text-[11px] tabular-nums"
                            />
                          </div>
                        )}
                      </div>

                      {/* Recitation (Optional — defaults to empty/unrecorded) */}
                      <div className="lg:col-span-2">
                        <select
                          aria-label={`تسميع ${row.studentName}`}
                          value={row.recitation}
                          onChange={(e) => updateRow(row.studentId, { recitation: e.target.value })}
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-[11px]"
                        >
                          <option value="">تسميع: لم يُسجّل</option>
                          <option value="ممتاز">تسميع: ممتاز</option>
                          <option value="جيد جداً">تسميع: جيد جداً</option>
                          <option value="جيد">تسميع: جيد</option>
                          <option value="ضعيف">تسميع: ضعيف</option>
                          <option value="لم يسمع">تسميع: لم يسمع</option>
                        </select>
                      </div>

                      {/* Homework (Optional — defaults to empty/unrecorded) */}
                      <div className="lg:col-span-2">
                        <select
                          aria-label={`واجب ${row.studentName}`}
                          value={row.homework}
                          onChange={(e) => updateRow(row.studentId, { homework: e.target.value })}
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-[11px]"
                        >
                          <option value="">واجب: لم يُسجّل</option>
                          <option value="مكتمل">واجب: مكتمل</option>
                          <option value="ناقص">واجب: ناقص</option>
                          <option value="لم يحل">واجب: لم يحل</option>
                        </select>
                      </div>

                      {/* Score / Note */}
                      <div className="lg:col-span-2 flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={row.quizScore}
                          onChange={(e) => updateRow(row.studentId, { quizScore: e.target.value })}
                          placeholder="تقييم /10"
                          className="w-20 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-[11px] tabular-nums"
                        />
                        <input
                          type="text"
                          value={row.notes}
                          onChange={(e) => updateRow(row.studentId, { notes: e.target.value })}
                          placeholder="ملاحظة"
                          className="flex-1 min-w-[70px] h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A192F]/40 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 tabular-nums">
                حاضر: {rows.filter((r) => r.status === 'present').length} · متأخر:{' '}
                {rows.filter((r) => r.status === 'late').length} · غائب:{' '}
                {rows.filter((r) => r.status === 'absent').length}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={saving || rows.length === 0}
                  onClick={handleSaveSession}
                  data-testid="live-session-save-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-5 py-2 text-xs font-bold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'جاري الحفظ المحلي...' : 'حفظ واعتماد الحصة'}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
