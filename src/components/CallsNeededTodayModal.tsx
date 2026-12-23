import React, { useMemo } from 'react';
import { Copy, MessageCircle, PhoneCall, X } from 'lucide-react';
import type { AttendanceRecord, ExamAttempt, Student } from '../types';
import { buildWhatsAppUrl, isRealWhatsAppPhone } from '../lib/whatsapp';

interface CallsNeededTodayModalProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  attendance: AttendanceRecord[];
  attempts: ExamAttempt[];
  teacherName?: string;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const CallsNeededTodayModal: React.FC<CallsNeededTodayModalProps> = ({
  open,
  onClose,
  students,
  attendance,
  attempts,
  teacherName = 'الأستاذ أحمد أبو',
  notify,
}) => {
  const priorityList = useMemo(() => {
    const out: Array<{
      student: Student;
      reasons: string[];
      script: string;
    }> = [];

    students
      .filter((s) => !s.isArchived)
      .forEach((stu) => {
        const recentAtt = attendance
          .filter((a) => a.studentId === stu.id)
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
          .slice(0, 6);
        const absences = recentAtt.filter((a) => a.status === 'absent').length;

        const recentExams = attempts
          .filter((at) => at.studentId === stu.id && at.maxScore && at.maxScore > 0)
          .sort((a, b) =>
            String(b.submittedAt || b.startedAt || '').localeCompare(
              String(a.submittedAt || a.startedAt || '')
            )
          )
          .slice(0, 3);
        const lowExams = recentExams.filter(
          (at) => ((at.totalScore ?? 0) / (at.maxScore || 1)) * 100 < 60
        ).length;

        const reasons: string[] = [];
        if (absences >= 2) reasons.push(`تغيّب ${absences} مرات مؤخراً`);
        if (lowExams >= 1) reasons.push(`انخفاض درجة في ${lowExams} امتحان أخير`);

        if (reasons.length > 0) {
          const script = `السلام عليكم ولي أمر الطالب/ة ${stu.fullName}، معكم ${teacherName}. نطمئن على الطالب لأننا لاحظنا: ${reasons.join(' و ')}. حريصون دائماً على متابعته ودعمه للعودة لأفضل مستوى — نرحب بتواصلكم لتحديد موعد مراجعة أو حصة تعويضية.`;
          out.push({ student: stu, reasons, script });
        }
      });

    return out.sort((a, b) => b.reasons.length - a.reasons.length);
  }, [students, attendance, attempts, teacherName]);

  if (!open) return null;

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
            <PhoneCall className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                قائمة «يحتاجون مكالمة اليوم» الذكية ({priorityList.length})
              </h3>
              <p className="text-[11px] text-slate-300">
                طلاب رصدت المنصة حاجتهم لمتابعة سريعة بسبب الغياب المتكرر أو تراجع الدرجات
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          {priorityList.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              ممتاز! لا يوجد طلاب يظهر عليهم تراجع أو غياب متكرر حالياً.
            </div>
          ) : (
            priorityList.map((row) => {
              const phone = row.student.parentPhone || row.student.studentPhone || '';
              const hasPhone = isRealWhatsAppPhone(phone);
              return (
                <div
                  key={row.student.id}
                  className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/15 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-[#0A192F] dark:text-white">{row.student.fullName}</div>
                      <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        {row.reasons.join(' · ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(row.script);
                            notify?.('success', 'تم نسخ نص المكالمة/الرسالة!');
                          } catch {
                            notify?.('info', 'تعذر النسخ التلقائي.');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <Copy className="w-3 h-3" />
                        <span>نسخ السكريبت</span>
                      </button>
                      {hasPhone && (
                        <a
                          href={buildWhatsAppUrl(phone, row.script)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-bold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-900/50 rounded-lg p-2.5 border border-slate-200 dark:border-slate-800">
                    {row.script}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
