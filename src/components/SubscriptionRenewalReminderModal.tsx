import React, { useMemo } from 'react';
import { BellRing, Copy, MessageCircle, X } from 'lucide-react';
import type { Payment, Student } from '../types';
import { buildWhatsAppUrl, isRealWhatsAppPhone } from '../lib/whatsapp';
import { copyTextSafely } from '../lib/clipboard';

interface SubscriptionRenewalReminderModalProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  payments: Payment[];
  teacherName?: string;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SubscriptionRenewalReminderModal: React.FC<SubscriptionRenewalReminderModalProps> = ({
  open,
  onClose,
  students,
  payments,
  teacherName = 'الأستاذ أحمد أبو',
  notify,
}) => {
  const now = new Date();
  const currentMonthKey = now.toISOString().slice(0, 7);
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(0, lastDayOfMonth - now.getDate());
  const isUrgentWindow = daysLeft <= 3;

  const dueList = useMemo(() => {
    const out: Array<{
      student: Student;
      expected: number;
      paid: number;
      remaining: number;
      message: string;
    }> = [];

    students
      .filter((s) => !s.isArchived)
      .forEach((stu) => {
        const expected = stu.monthlyFee || 0;
        const monthPays = payments.filter(
          (p) => p.studentId === stu.id && p.monthKey === currentMonthKey
        );
        const paid = monthPays.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
        const required = monthPays.reduce((acc, p) => Math.max(acc, p.requiredAmount || 0), expected);
        const remaining = Math.max(0, required - paid);

        if (remaining > 0 || (required === 0 && monthPays.length === 0)) {
          const dayNote =
            daysLeft === 0
              ? 'ينتهي اليوم'
              : daysLeft <= 3
              ? `باقي ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'} على التجديد`
              : `تذكير مبكر لتجديد اشتراك شهر ${currentMonthKey}`;
          const amountPart = remaining > 0 ? ` — المتبقي: ${remaining} ج.م` : '';
          const message = `السلام عليكم ولي أمر الطالب/ة ${stu.fullName}، معكم ${teacherName}. نود تذكيركم بلطف بموعد تجديد اشتراك شهر ${currentMonthKey} (${dayNote}${amountPart}). شكراً لتعاونكم الدائم معنا.`;
          out.push({
            student: stu,
            expected: required,
            paid,
            remaining,
            message,
          });
        }
      });

    return out.sort((a, b) => b.remaining - a.remaining);
  }, [students, payments, currentMonthKey, daysLeft, teacherName]);

  if (!open) return null;

  const copyAllList = async () => {
    const text = dueList
      .map(
        (d, i) =>
          `${i + 1}. ${d.student.fullName} (${d.student.grade}) — المتبقي: ${
            d.remaining > 0 ? `${d.remaining} ج.م` : 'لم يُسجّل بعد'
          } — هاتف: ${d.student.parentPhone || d.student.studentPhone || 'غير مسجل'}`
      )
      .join('\n');
    const ok = await copyTextSafely(
      `قائمة تذكير تجديد اشتراك شهر ${currentMonthKey} (${daysLeft} يوم متبقي):\n${text}`
    );
    notify?.(ok ? 'success' : 'error', ok ? 'تم نسخ قائمة التذكيرات بالكامل!' : 'تعذر النسخ الآن.');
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
        <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                تذكير تجديد الاشتراك — شهر {currentMonthKey} ({dueList.length})
              </h3>
              <p className="text-[11px] text-slate-300 tabular-nums">
                {isUrgentWindow
                  ? `تنبيه عاجل: باقي ${daysLeft} يوم فقط على نهاية الشهر والتجديد`
                  : `باقي ${daysLeft} يوم على نهاية الشهر — قائمة استباقية جاهزة لرسائل واتساب`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {dueList.length > 0 && (
              <button
                type="button"
                onClick={() => void copyAllList()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3 py-1.5 text-xs font-black whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ القائمة</span>
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-2.5 max-h-[70vh] overflow-y-auto text-xs">
          {dueList.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold">
              ممتاز! جميع الطلاب النشطين مسددون اشتراك شهر {currentMonthKey} بالكامل.
            </div>
          ) : (
            dueList.map((row) => {
              const phone = row.student.parentPhone || row.student.studentPhone || '';
              const hasPhone = isRealWhatsAppPhone(phone);
              return (
                <div
                  key={row.student.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-black text-[#0A192F] dark:text-white truncate">
                      {row.student.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {row.student.grade} · مدفوع: {row.paid.toLocaleString('ar-EG')} ج.م ·{' '}
                      <strong className="text-amber-700 dark:text-amber-400">
                        {row.remaining > 0
                          ? `متبقي ${row.remaining.toLocaleString('ar-EG')} ج.م`
                          : 'لم يُسجّل اشتراك الشهر'}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(row.message);
                        notify?.(ok ? 'success' : 'error', ok ? 'تم نسخ رسالة التذكير!' : 'تعذر النسخ.');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      <Copy className="w-3 h-3" />
                      <span>نسخ</span>
                    </button>
                    {hasPhone && (
                      <a
                        href={buildWhatsAppUrl(phone, row.message)}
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
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
