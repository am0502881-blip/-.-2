import React, { useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { AttendanceRecord, Group, Payment, Student } from '../types';

interface GroupPrintSheetModalProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  students: Student[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  teacherName?: string;
}

export const GroupPrintSheetModal: React.FC<GroupPrintSheetModalProps> = ({
  open,
  onClose,
  groups,
  students,
  attendance,
  payments,
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
}) => {
  const [groupId, setGroupId] = useState<string>(groups[0]?.id || '');
  const [monthKey, setMonthKey] = useState<string>(() => new Date().toISOString().slice(0, 7));

  const activeGroup = groups.find((g) => g.id === groupId) || null;

  const roster = useMemo(() => {
    const pool = students.filter(
      (s) => !s.isArchived && (!groupId || s.groupIds.includes(groupId))
    );
    return pool.map((stu, idx) => {
      const att = attendance.filter(
        (a) => a.studentId === stu.id && a.date.startsWith(monthKey)
      );
      const present = att.filter((a) => a.status === 'present' || a.status === 'late').length;
      const absent = att.filter((a) => a.status === 'absent').length;
      const attPct = att.length > 0 ? Math.round((present / att.length) * 100) : null;
      const paid = payments
        .filter((p) => p.studentId === stu.id && (p.monthKey === monthKey || (p.paymentDate || '').startsWith(monthKey)))
        .reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0);
      const expected = Number(stu.monthlyFee || activeGroup?.monthlyFee || 0);
      const remaining = Math.max(0, expected - paid);
      return { idx: idx + 1, student: stu, present, absent, attPct, paid, remaining };
    });
  }, [students, groupId, attendance, payments, monthKey, activeGroup]);

  if (!open) return null;

  const totalPaid = roster.reduce((s, r) => s + r.paid, 0);
  const totalRemaining = roster.reduce((s, r) => s + r.remaining, 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden my-6 border border-slate-200"
      >
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              className="rounded-lg bg-white/10 border border-white/20 text-white px-2.5 py-1.5 font-bold [&>option]:text-slate-900"
            >
              <option value="">كل المجموعات</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="rounded-lg bg-white/10 border border-white/20 text-white px-2.5 py-1.5 font-bold"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-4 py-1.5 text-xs font-black whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة / حفظ PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable 1-Page A4 Sheet */}
        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between border-b-2 border-[#0A192F] pb-3">
            <div>
              <h2 className="text-lg font-black text-[#0A192F]">
                كشف الحضور والمصروفات الشهري — {activeGroup?.name || 'جميع المجموعات'}
              </h2>
              <p className="text-xs font-bold text-slate-600 mt-0.5">
                {teacherName} · الشهر: <span className="tabular-nums">{monthKey}</span> · عدد الطلاب: <span className="tabular-nums">{roster.length}</span>
              </p>
            </div>
            <div className="text-left text-xs font-bold tabular-nums">
              <div className="text-emerald-700">إجمالي المحصّل: {totalPaid} ج.م</div>
              <div className="text-rose-700">إجمالي المتبقي: {totalRemaining} ج.م</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-[#0A192F] text-white">
                  <th className="p-2 border border-slate-300">#</th>
                  <th className="p-2 border border-slate-300">اسم الطالب</th>
                  <th className="p-2 border border-slate-300">رقم ولي الأمر</th>
                  <th className="p-2 border border-slate-300 text-center">حضور</th>
                  <th className="p-2 border border-slate-300 text-center">غياب</th>
                  <th className="p-2 border border-slate-300 text-center">النسبة</th>
                  <th className="p-2 border border-slate-300 text-center">المدفوع</th>
                  <th className="p-2 border border-slate-300 text-center">المتبقي</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((r) => (
                  <tr key={r.student.id} className="even:bg-slate-50">
                    <td className="p-2 border border-slate-200 tabular-nums font-bold">{r.idx}</td>
                    <td className="p-2 border border-slate-200 font-bold">{r.student.fullName}</td>
                    <td className="p-2 border border-slate-200 tabular-nums font-mono text-[11px]">
                      {r.student.parentPhone || r.student.studentPhone || '—'}
                    </td>
                    <td className="p-2 border border-slate-200 text-center tabular-nums text-emerald-700 font-bold">{r.present}</td>
                    <td className="p-2 border border-slate-200 text-center tabular-nums text-rose-700 font-bold">{r.absent}</td>
                    <td className="p-2 border border-slate-200 text-center tabular-nums font-bold">
                      {r.attPct !== null ? `${r.attPct}%` : '—'}
                    </td>
                    <td className="p-2 border border-slate-200 text-center tabular-nums font-bold text-emerald-700">
                      {r.paid} ج.م
                    </td>
                    <td className="p-2 border border-slate-200 text-center tabular-nums font-bold text-rose-700">
                      {r.remaining > 0 ? `${r.remaining} ج.م` : 'مسدد ✓'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-4 text-xs font-bold text-slate-500">
            <span>تاريخ الطباعة: {new Date().toISOString().slice(0, 10)}</span>
            <span>توقيع المعلم / السنتر: _______________________</span>
          </div>
        </div>
      </div>
    </div>
  );
};
