import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  Download,
  FileCheck2,
  MessageCircle,
  Minus,
  Printer,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import type { AttendanceRecord, ExamAttempt, Student } from '../types';
import { buildWhatsAppUrl, isRealWhatsAppPhone } from '../lib/whatsapp';
import { QrCodeSvg } from './QrCodeSvg';
import { getShareableAppOrigin } from '../lib/clipboard';

interface MonthlyReportCardModalProps {
  open: boolean;
  onClose: () => void;
  student: Student;
  attempts: ExamAttempt[];
  attendance: AttendanceRecord[];
  points?: number;
  teacherName?: string;
  initialNote?: string;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

function getMonthKeyOffset(monthsBack: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsBack);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatArabicMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  try {
    return new Date(y, m - 1, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  } catch {
    return monthKey;
  }
}

export const MonthlyReportCardModal: React.FC<MonthlyReportCardModalProps> = ({
  open,
  onClose,
  student,
  attempts,
  attendance,
  points = 0,
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  initialNote = '',
  notify,
}) => {
  const [monthKey, setMonthKey] = useState(() => getMonthKeyOffset(0));
  const [closingNote, setClosingNote] = useState(
    initialNote || 'أداء متميز وجهد واضح هذا الشهر — نواصل معاً نحو القمة والدرجات النهائية.'
  );
  const [exporting, setExporting] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const prevMonthKey = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y || 2026, (m || 1) - 1, 1);
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [monthKey]);

  const metrics = useMemo(() => {
    const calcMonth = (mk: string) => {
      const mAtt = attendance.filter(
        (r) => r.studentId === student.id && (r.date || '').slice(0, 7) === mk
      );
      const presentCnt = mAtt.filter((r) => r.status === 'present' || r.status === 'late').length;
      const absentCnt = mAtt.filter((r) => r.status === 'absent').length;
      const hwCompleted = mAtt.filter((r) => r.homework === 'مكتمل' || r.homework === 'متميز').length;
      const attPct = mAtt.length > 0 ? Math.round((presentCnt / mAtt.length) * 100) : null;
      const hwPct = mAtt.length > 0 ? Math.round((hwCompleted / mAtt.length) * 100) : null;

      const mExams = attempts.filter((a) => {
        if (a.studentId !== student.id || a.status === 'in_progress' || !a.maxScore) return false;
        const dt = (a.submittedAt || a.startedAt || '').slice(0, 7);
        return dt === mk;
      });
      const avgExamPct =
        mExams.length > 0
          ? Math.round(
              mExams.reduce(
                (sum, a) =>
                  sum + ((a.totalScore ?? a.objectiveScore ?? 0) / Math.max(1, a.maxScore || 1)) * 100,
                0
              ) / mExams.length
            )
          : null;
      const bestExamPct =
        mExams.length > 0
          ? Math.round(
              Math.max(
                ...mExams.map(
                  (a) => ((a.totalScore ?? a.objectiveScore ?? 0) / Math.max(1, a.maxScore || 1)) * 100
                )
              )
            )
          : null;

      return {
        sessions: mAtt.length,
        presentCnt,
        absentCnt,
        attPct,
        hwPct,
        examsCount: mExams.length,
        avgExamPct,
        bestExamPct,
      };
    };

    const cur = calcMonth(monthKey);
    const prev = calcMonth(prevMonthKey);
    const examDelta =
      cur.avgExamPct !== null && prev.avgExamPct !== null ? cur.avgExamPct - prev.avgExamPct : null;
    const attDelta = cur.attPct !== null && prev.attPct !== null ? cur.attPct - prev.attPct : null;

    const tier =
      cur.avgExamPct === null
        ? 'متابعة مستمرة'
        : cur.avgExamPct >= 90
        ? 'متفوق ومتميز'
        : cur.avgExamPct >= 75
        ? 'أداء جيد جداً'
        : cur.avgExamPct >= 60
        ? 'يحتاج تركيزاً إضافياً'
        : 'خطة دعم ومتابعة';

    return { cur, prev, examDelta, attDelta, tier };
  }, [attendance, attempts, student.id, monthKey, prevMonthKey]);

  if (!open) return null;

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `النشرة_الشهرية_${student.fullName.replace(/\s+/g, '_')}_${monthKey}.png`;
      a.click();
      notify?.('success', 'تم تحميل بطاقة النشرة الشهرية بصيغة صورة عالية الجودة!');
    } catch {
      notify?.('error', 'تعذر تحميل الصورة حالياً، يمكنك استخدام زر الطباعة.');
    } finally {
      setExporting(false);
    }
  };

  const whatsappText = [
    `النشرة الشهرية للطالب/ة: ${student.fullName}`,
    `الصف: ${student.grade} · الشهر: ${formatArabicMonth(monthKey)}`,
    metrics.cur.attPct !== null
      ? `الحضور: ${metrics.cur.attPct}% (${metrics.cur.presentCnt} من ${metrics.cur.sessions} حصة)`
      : `الحضور: ${metrics.cur.sessions} حصص مسجلة`,
    metrics.cur.avgExamPct !== null
      ? `متوسط الامتحانات: ${metrics.cur.avgExamPct}% (${metrics.cur.examsCount} اختبارات)`
      : 'الامتحانات: لا توجد اختبارات مسجلة لهذا الشهر',
    metrics.examDelta !== null
      ? `التحسن عن الشهر السابق: ${metrics.examDelta >= 0 ? '+' : ''}${metrics.examDelta}%`
      : '',
    metrics.cur.hwPct !== null ? `الالتزام بالواجبات: ${metrics.cur.hwPct}%` : '',
    `رصيد نقاط التميز: ${points} نقطة`,
    `ملاحظة الأستاذ: ${closingNote}`,
    `— منصة الأستاذ ${teacherName}`,
  ]
    .filter(Boolean)
    .join('\n');

  const canWhatsapp = isRealWhatsAppPhone(student.parentPhone);
  const verifyUrl = `${getShareableAppOrigin()}/?report=${encodeURIComponent(student.id)}&m=${encodeURIComponent(monthKey)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        {/* Controls (hidden in print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              النشرة الشهرية المصوّرة لولي الأمر
            </h3>
            <p className="text-xs text-slate-500">
              جاهزة للتحميل كصورة واحدة ومشاركتها عبر واتساب نهاية الشهر
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs no-print">
          <div>
            <label className="block font-bold mb-1 text-slate-600 dark:text-slate-300">الشهر الدراسي</label>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold mb-1 text-slate-600 dark:text-slate-300">ملاحظة الأستاذ الختامية</label>
            <input
              type="text"
              value={closingNote}
              onChange={(e) => setClosingNote(e.target.value)}
              placeholder="اكتب رسالة تحفيزية أو توجيه مختصر لولي الأمر..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </div>
        </div>

        {/* Visual Downloadable Card */}
        <div
          ref={cardRef}
          dir="rtl"
          className="rounded-2xl overflow-hidden bg-[#0A192F] text-white border-2 border-[#D4AF37] p-6 space-y-5"
        >
          {/* Masthead */}
          <div className="flex items-start justify-between gap-4 border-b border-[#D4AF37]/40 pb-4">
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-[#FDE68A]">
                النشرة الشهرية الرسمية · {formatArabicMonth(monthKey)}
              </p>
              <h2 className="text-xl sm:text-2xl font-display font-black text-white">
                {student.fullName}
              </h2>
              <p className="text-xs text-slate-300">
                {student.grade} · {student.subjects.join(' / ') || 'المواد الدراسية'} · التقدير: {metrics.tier}
              </p>
            </div>
            <div className="text-left shrink-0">
              <p className="text-sm font-display font-black text-[#D4AF37]">{teacherName}</p>
              <p className="text-[11px] text-slate-300 tabular-nums mt-0.5">
                {new Date().toLocaleDateString('ar-EG')}
              </p>
            </div>
          </div>

          {/* 4 Clean KPI Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1">
              <CalendarCheck className="w-4 h-4 text-[#FDE68A] mx-auto" />
              <p className="text-[11px] text-slate-300">نسبة الحضور</p>
              <p className="text-xl font-display font-black text-white tabular-nums">
                {metrics.cur.attPct !== null ? `${metrics.cur.attPct}%` : '—'}
              </p>
              <p className="text-[10px] text-slate-300 tabular-nums">
                {metrics.cur.presentCnt} حضور · {metrics.cur.absentCnt} غياب
              </p>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1">
              <FileCheck2 className="w-4 h-4 text-emerald-300 mx-auto" />
              <p className="text-[11px] text-slate-300">متوسط الامتحانات</p>
              <p className="text-xl font-display font-black text-[#FDE68A] tabular-nums">
                {metrics.cur.avgExamPct !== null ? `${metrics.cur.avgExamPct}%` : '—'}
              </p>
              <p className="text-[10px] text-slate-300 tabular-nums">
                {metrics.cur.examsCount} اختبارات · أعلى {metrics.cur.bestExamPct ?? '—'}%
              </p>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1">
              <CheckCircle2 className="w-4 h-4 text-sky-300 mx-auto" />
              <p className="text-[11px] text-slate-300">التزام الواجبات</p>
              <p className="text-xl font-display font-black text-white tabular-nums">
                {metrics.cur.hwPct !== null ? `${metrics.cur.hwPct}%` : '—'}
              </p>
              <p className="text-[10px] text-slate-300">
                من إجمالي {metrics.cur.sessions} حصص
              </p>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1">
              <Trophy className="w-4 h-4 text-[#D4AF37] mx-auto" />
              <p className="text-[11px] text-slate-300">نقاط التميز</p>
              <p className="text-xl font-display font-black text-[#D4AF37] tabular-nums">
                {points}
              </p>
              <p className="text-[10px] text-slate-300">الرصيد التراكمي</p>
            </div>
          </div>

          {/* Month-over-month Comparison Bar */}
          <div className="rounded-xl bg-white/5 border border-[#D4AF37]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              {metrics.examDelta === null ? (
                <Minus className="w-4 h-4 text-slate-400" />
              ) : metrics.examDelta > 0 ? (
                <ArrowUpRight className="w-4 h-4 text-emerald-400" />
              ) : metrics.examDelta < 0 ? (
                <ArrowDownRight className="w-4 h-4 text-rose-400" />
              ) : (
                <Minus className="w-4 h-4 text-slate-300" />
              )}
              <span className="tabular-nums">
                <strong>الدرجات مقارنة بـ {formatArabicMonth(prevMonthKey)}:</strong>{' '}
                {metrics.examDelta === null
                  ? 'أول شهر مسجل للمقارنة'
                  : metrics.examDelta > 0
                  ? `تحسّن ملحوظ +${metrics.examDelta}%`
                  : metrics.examDelta < 0
                  ? `تراجع ${metrics.examDelta}% — يحتاج متابعة`
                  : 'ثبات في المستوى'}
              </span>
            </div>
            {metrics.attDelta !== null && (
              <span className="text-slate-300 tabular-nums">
                الحضور: {metrics.attDelta >= 0 ? `+${metrics.attDelta}%` : `${metrics.attDelta}%`}
              </span>
            )}
          </div>

          {/* Closing Note + QR */}
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#D4AF37]/30">
            <div className="space-y-1.5 flex-1">
              <p className="text-[11px] font-bold text-[#FDE68A] flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 fill-[#FDE68A]" />
                <span>كلمة الأستاذ الختامية</span>
              </p>
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                {closingNote}
              </p>
            </div>
            <div className="bg-white p-1.5 rounded-xl shrink-0 text-center">
              <QrCodeSvg value={verifyUrl} size={64} />
              <span className="block text-[9px] font-bold text-[#0A192F] mt-0.5">تقرير موثق</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'جارٍ التجهيز...' : 'تحميل كصورة PNG'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة</span>
            </button>
            {canWhatsapp && (
              <a
                href={buildWhatsAppUrl(student.parentPhone, whatsappText)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>إرسال لولي الأمر واتساب</span>
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
