import React, { useMemo, useState } from 'react';
import { ArrowUpCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { ALL_GRADES, GRADES_BY_STAGE, STAGES, type StageType, type Student } from '../types';
import { saveStudentWithInvites } from '../services/platformService';

interface GradePromotionModalProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const GradePromotionModal: React.FC<GradePromotionModalProps> = ({
  open,
  onClose,
  students,
  onRefresh,
  notify,
}) => {
  const activeGrades = useMemo(
    () =>
      Array.from(
        new Set(
          students
            .filter((s) => !s.isArchived && s.grade)
            .map((s) => s.grade)
        )
      ),
    [students]
  );

  const [sourceGrade, setSourceGrade] = useState<string>(activeGrades[0] || ALL_GRADES[0] || '');
  const [targetStage, setTargetStage] = useState<StageType>(STAGES[0]);
  const [targetGrade, setTargetGrade] = useState<string>(
    GRADES_BY_STAGE[STAGES[0]]?.[0] || ALL_GRADES[1] || ''
  );
  const [archiveMode, setArchiveMode] = useState(false);
  const [archiveLabel, setArchiveLabel] = useState(() => {
    const y = new Date().getFullYear();
    return `${y - 1}/${y}`;
  });
  const [busy, setBusy] = useState(false);

  const candidates = useMemo(
    () => students.filter((s) => !s.isArchived && s.grade === sourceGrade),
    [students, sourceGrade]
  );

  if (!open) return null;

  const targetGradeList = GRADES_BY_STAGE[targetStage] || [];

  const handleStageChange = (st: StageType) => {
    setTargetStage(st);
    setTargetGrade((GRADES_BY_STAGE[st] || [])[0] || '');
  };

  const handlePromote = async () => {
    if (candidates.length === 0) {
      notify('info', 'لا يوجد طلاب نشطون في هذا الصف حالياً.');
      return;
    }
    if (!archiveMode && (!targetGrade || targetGrade === sourceGrade)) {
      notify('info', 'اختر الصف الدراسي الجديد المختلف عن الصف الحالي.');
      return;
    }

    setBusy(true);
    let succeeded = 0;
    const stamp = `أرشيف ${archiveLabel.trim() || new Date().getFullYear()}: ${sourceGrade}`;

    for (const stu of candidates) {
      try {
        const nextNotes = [stu.notes?.trim(), stamp].filter(Boolean).join(' | ');
        const updated: Student = archiveMode
          ? {
              ...stu,
              isArchived: true,
              notes: nextNotes,
              updatedAt: new Date().toISOString(),
            }
          : {
              ...stu,
              stage: targetStage,
              grade: targetGrade,
              notes: nextNotes,
              updatedAt: new Date().toISOString(),
            };
        await saveStudentWithInvites(updated, false);
        succeeded += 1;
      } catch {
        // continue promoting remaining students
      }
    }

    setBusy(false);
    await onRefresh();
    if (succeeded > 0) {
      notify(
        'success',
        archiveMode
          ? `تم أرشفة ${succeeded} طالب/ة من «${sourceGrade}» مع حفظ كامل السجل التاريخي.`
          : `تم ترحيل ${succeeded} طالب/ة من «${sourceGrade}» إلى «${targetGrade}» بنجاح مع حفظ أرشيف السنة السابقة!`
      );
      onClose();
    } else {
      notify('error', 'تعذر تنفيذ الترحيل الآن — تأكد من الاتصال وحاول مرة أخرى.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6"
      >
        <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ArrowUpCircle className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                ترحيل صف دراسي محدد نهاية السنة
              </h3>
              <p className="text-[11px] text-slate-300">
                انقل طلاب صف واحد فقط إلى الصف الأعلى مع توثيق أرشيف السنة السابقة تلقائياً في ملف كل طالب
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الصف الحالي (المراد ترحيله)</label>
              <select
                value={sourceGrade}
                onChange={(e) => setSourceGrade(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
              >
                {activeGrades.length === 0 ? (
                  <option value="">لا توجد صفوف نشطة</option>
                ) : (
                  activeGrades.map((g) => (
                    <option key={g} value={g}>
                      {g} ({students.filter((s) => !s.isArchived && s.grade === g).length} طالب)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">مسمّى أرشيف العام الدراسي</label>
              <input
                type="text"
                value={archiveLabel}
                onChange={(e) => setArchiveLabel(e.target.value)}
                placeholder="مثال: 2025/2026"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={archiveMode}
              onChange={(e) => setArchiveMode(e.target.checked)}
              className="rounded border-slate-300 text-[#C89B3C]"
            />
            <span>أرشفة طلاب هذا الصف فقط (تخريج / انتهاء المرحلة)</span>
          </label>

          {!archiveMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">المرحلة الجديدة</label>
                <select
                  value={targetStage}
                  onChange={(e) => handleStageChange(e.target.value as StageType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الصف الجديد</label>
                <select
                  value={targetGrade}
                  onChange={(e) => setTargetGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                >
                  {targetGradeList.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Live Preview */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2 max-h-48 overflow-y-auto">
            <div className="font-bold text-[#0A192F] dark:text-[#FDE68A] tabular-nums">
              معاينة الطلاب المشمولين ({candidates.length} طالب/ة):
            </div>
            {candidates.length === 0 ? (
              <p className="text-slate-400">لا يوجد طلاب في هذا الصف.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {candidates.slice(0, 40).map((s) => (
                  <span
                    key={s.id}
                    className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold text-[11px]"
                  >
                    {s.fullName}
                  </span>
                ))}
                {candidates.length > 40 && (
                  <span className="text-[11px] font-bold text-slate-500">
                    +{candidates.length - 40} آخرين
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-bold"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={busy || candidates.length === 0}
              onClick={() => void handlePromote()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-5 py-2 font-black disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>
                {busy
                  ? 'جاري الترحيل...'
                  : archiveMode
                  ? `أرشفة ${candidates.length} طالب/ة`
                  : `ترحيل ${candidates.length} طالب/ة الآن`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
