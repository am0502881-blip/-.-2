import React, { useMemo, useState } from 'react';
import { CheckCircle2, Copy, MessageCircle, Send, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, Group, ScheduleSlot, Student } from '../types';
import { buildWhatsAppUrl, isRealWhatsAppPhone } from '../lib/whatsapp';
import { copyTextSafely } from '../lib/clipboard';

interface EndSessionSummaryModalProps {
  open: boolean;
  onClose: () => void;
  group?: Group | null;
  dateIso: string;
  lessonTitle: string;
  groupStudents: Student[];
  savedAttendance: AttendanceRecord[];
  draftStatuses: Record<string, { status: AttendanceStatus }>;
  scheduleSlots: ScheduleSlot[];
  teacherName?: string;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const EndSessionSummaryModal: React.FC<EndSessionSummaryModalProps> = ({
  open,
  onClose,
  group,
  dateIso,
  lessonTitle,
  groupStudents,
  savedAttendance,
  draftStatuses,
  scheduleSlots,
  teacherName = 'الأستاذ أحمد أبو',
  notify,
}) => {
  const [homeworkNote, setHomeworkNote] = useState('');

  const summary = useMemo(() => {
    const present: Student[] = [];
    const absent: Student[] = [];
    const late: Student[] = [];

    for (const stu of groupStudents) {
      const draft = draftStatuses[stu.id]?.status;
      const saved = savedAttendance.find(
        (a) => a.studentId === stu.id && a.date === dateIso && (!group || a.groupId === group.id)
      )?.status;
      const st = draft || saved || 'present';
      if (st === 'absent') absent.push(stu);
      else if (st === 'late') late.push(stu);
      else present.push(stu);
    }

    const nextSlot = scheduleSlots[0];
    const nextLine = nextSlot
      ? `موعد الحصة القادمة: ${nextSlot.dayOfWeek} الساعة ${nextSlot.startTime}`
      : 'سنبلغكم بموعد الحصة القادمة عبر الجروب';

    const groupDigest = [
      `ملخص حصة اليوم — ${group?.name || 'المجموعة'} (${dateIso})`,
      `الدرس: ${lessonTitle.trim() || 'مراجعة وشرح المنهج'}`,
      `الحضور: ${present.length + late.length} حاضر (متأخر: ${late.length}) | الغياب: ${absent.length}`,
      homeworkNote.trim() ? `الواجب المطلوب: ${homeworkNote.trim()}` : '',
      nextLine,
      `مع تحيات ${teacherName}`,
    ]
      .filter(Boolean)
      .join('\n');

    return { present, absent, late, groupDigest };
  }, [groupStudents, draftStatuses, savedAttendance, dateIso, group, lessonTitle, homeworkNote, scheduleSlots, teacherName]);

  if (!open) return null;

  const copyAllAbsentees = async () => {
    const text = summary.absent
      .map((s, i) => `${i + 1}. ${s.fullName} — ${s.parentPhone || s.studentPhone || 'بدون هاتف'}`)
      .join('\n');
    const ok = await copyTextSafely(`قائمة الغائبين في ${group?.name || 'المجموعة'} (${dateIso}):\n${text}`);
    notify(ok ? 'success' : 'error', ok ? 'تم نسخ قائمة الغائبين وأرقامهم!' : 'تعذر النسخ.');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6"
      >
        <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Send className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                إنهاء الحصة ورسائل واتساب المجمّعة
              </h3>
              <p className="text-[11px] text-slate-300">
                {group?.name || 'المجموعة'} · {dateIso} — تواصل فوري مع الغائبين وملخص جاهز لجروب الحاضرين
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Quick stats */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25 p-3">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">الحاضرون</div>
              <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                {summary.present.length}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/25 p-3">
              <div className="text-[11px] text-amber-700 dark:text-amber-300 font-bold">المتأخرون</div>
              <div className="text-xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
                {summary.late.length}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/25 p-3">
              <div className="text-[11px] text-rose-700 dark:text-rose-300 font-bold">الغائبون</div>
              <div className="text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums">
                {summary.absent.length}
              </div>
            </div>
          </div>

          {/* Group Summary Message */}
          <div className="rounded-2xl border border-[#C89B3C]/40 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-[#0A192F] dark:text-[#FDE68A]">
                ملخص الحصة الجاهز لجروب الحاضرين (واتساب)
              </h4>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextSafely(summary.groupDigest);
                  notify(ok ? 'success' : 'error', ok ? 'تم نسخ ملخص الحصة لجروب الواتساب!' : 'تعذر النسخ.');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3.5 py-1.5 font-black whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ ملخص الجروب</span>
              </button>
            </div>
            <input
              type="text"
              value={homeworkNote}
              onChange={(e) => setHomeworkNote(e.target.value)}
              placeholder="اكتب الواجب المطلوب للحصة القادمة (اختياري)..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
            />
            <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-3 leading-relaxed">
              {summary.groupDigest}
            </pre>
          </div>

          {/* Absentees WhatsApp batch */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-rose-700 dark:text-rose-400">
                رسائل أولياء أمور الغائبين فقط ({summary.absent.length})
              </h4>
              {summary.absent.length > 0 && (
                <button
                  type="button"
                  onClick={() => void copyAllAbsentees()}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1 font-bold text-rose-700 dark:text-rose-300"
                >
                  <Copy className="w-3 h-3" />
                  <span>نسخ قائمة الغائبين</span>
                </button>
              )}
            </div>

            {summary.absent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 p-5 text-center font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>حضور مكتمل اليوم — لا يوجد غائبون!</span>
              </div>
            ) : (
              summary.absent.map((stu) => {
                const phone = stu.parentPhone || stu.studentPhone || '';
                const msg = `السلام عليكم ولي أمر الطالب/ة ${stu.fullName}، معكم ${teacherName}. نحيطكم علماً بتغيّب الطالب عن حصة اليوم (${dateIso} — ${group?.name || 'المجموعة'}${lessonTitle.trim() ? `، درس: ${lessonTitle.trim()}` : ''}). نرجو الاطمئنان والتنسيق لتعويض الحصة.`;
                return (
                  <div
                    key={stu.id}
                    className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/15 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-black text-[#0A192F] dark:text-white">{stu.fullName}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {phone || 'لا يوجد رقم هاتف مسجل'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafely(msg);
                          notify(ok ? 'success' : 'error', ok ? 'تم نسخ رسالة الغياب!' : 'تعذر النسخ.');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <Copy className="w-3 h-3" />
                        <span>نسخ</span>
                      </button>
                      {isRealWhatsAppPhone(phone) && (
                        <a
                          href={buildWhatsAppUrl(phone, msg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-bold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>إرسال واتساب</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
