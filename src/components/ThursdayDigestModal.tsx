import React, { useMemo, useState } from 'react';
import { Copy, MessageCircle, Send, X } from 'lucide-react';
import type { AttendanceRecord, ExamAttempt, Group, Student } from '../types';
import { buildWhatsAppUrl, isRealWhatsAppPhone } from '../lib/whatsapp';

interface ThursdayDigestModalProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  students: Student[];
  attendance: AttendanceRecord[];
  attempts: ExamAttempt[];
  teacherName?: string;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ThursdayDigestModal: React.FC<ThursdayDigestModalProps> = ({
  open,
  onClose,
  groups,
  students,
  attendance,
  attempts,
  teacherName = 'الأستاذ أحمد أبو',
  notify,
}) => {
  const [groupId, setGroupId] = useState<string>('');

  const sevenDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  }, []);

  const rows = useMemo(() => {
    const pool = students.filter(
      (s) => !s.isArchived && (!groupId || s.groupIds.includes(groupId))
    );
    return pool.map((stu) => {
      const recentAtt = attendance.filter(
        (a) => a.studentId === stu.id && a.date >= sevenDaysAgo
      );
      const present = recentAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
      const absent = recentAtt.filter((a) => a.status === 'absent').length;
      const recentAttempts = attempts.filter(
        (at) => at.studentId === stu.id && (at.submittedAt || at.startedAt).slice(0, 10) >= sevenDaysAgo
      );
      const bestPct =
        recentAttempts.length > 0
          ? Math.max(
              ...recentAttempts.map((a) =>
                a.maxScore && a.maxScore > 0 ? Math.round(((a.totalScore ?? 0) / a.maxScore) * 100) : 0
              )
            )
          : null;

      const msg = [
        `تحية طيبة ولي أمر الطالب/ة ${stu.fullName} — ملخص الأسبوع مع ${teacherName}:`,
        `• الحضور آخر 7 أيام: ${present} حصة${absent > 0 ? ` (غياب: ${absent})` : ' (التزام ممتاز)'}`,
        bestPct !== null
          ? `• أعلى درجة في امتحانات الأسبوع: ${bestPct}%`
          : `• لا توجد امتحانات مسجلة هذا الأسبوع`,
        `نتمنى له دوام التفوق والنجاح!`,
      ].join('\n');

      return { student: stu, present, absent, bestPct, msg };
    });
  }, [students, groupId, attendance, attempts, sevenDaysAgo, teacherName]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6"
      >
        <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Send className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                رسالة «ملخص الخميس» الأسبوعي لأولياء الأمور
              </h3>
              <p className="text-[11px] text-slate-300">
                تقرير أسبوعي خفيف جاهز بضغطة واحدة للإرسال عبر واتساب لكل طالب في المجموعة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label className="font-bold text-slate-600 dark:text-slate-300">اختر المجموعة:</label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
              >
                <option value="">كل الطلاب النشطين ({students.filter((s) => !s.isArchived).length})</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={async () => {
                const all = rows.map((r) => r.msg).join('\n\n────────\n\n');
                try {
                  await navigator.clipboard.writeText(all);
                  notify?.('success', `تم نسخ ملخص الأسبوع لـ ${rows.length} طالب!`);
                } catch {
                  notify?.('info', 'تعذر النسخ التلقائي.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 text-xs font-black whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>نسخ ملخص المجموعة كاملة ({rows.length})</span>
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto space-y-2.5 pr-1">
            {rows.length === 0 ? (
              <div className="p-8 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                لا يوجد طلاب في هذا الاختيار.
              </div>
            ) : (
              rows.map((r) => {
                const phone = r.student.parentPhone || r.student.studentPhone || '';
                const hasPhone = isRealWhatsAppPhone(phone);
                return (
                  <div
                    key={r.student.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-black text-[#0A192F] dark:text-white">{r.student.fullName}</span>
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          حضور: {r.present} {r.absent > 0 ? `· غياب: ${r.absent}` : ''} {r.bestPct !== null ? `· أعلى درجة: ${r.bestPct}%` : ''}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 whitespace-pre-line">
                        {r.msg}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(r.msg);
                            notify?.('success', `تم نسخ ملخص ${r.student.fullName}`);
                          } catch {
                            notify?.('info', 'تعذر النسخ التلقائي.');
                          }
                        }}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                      >
                        نسخ
                      </button>
                      {hasPhone && (
                        <a
                          href={buildWhatsAppUrl(phone, r.msg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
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
