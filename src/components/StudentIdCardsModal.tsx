import React, { useMemo, useState } from 'react';
import { CreditCard, Printer, QrCode, Users, X } from 'lucide-react';
import { QrCodeSvg } from './QrCodeSvg';
import { getShareableAppOrigin } from '../lib/clipboard';
import { getStudentReferralCode } from '../services/platformService';
import type { Group, Student } from '../types';

interface StudentIdCardsModalProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  groups: Group[];
  teacherName?: string;
}

export const StudentIdCardsModal: React.FC<StudentIdCardsModalProps> = ({
  open,
  onClose,
  students,
  groups,
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
}) => {
  const activeStudents = useMemo(() => students.filter((s) => !s.isArchived), [students]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [cardMode, setCardMode] = useState<'qr_portal' | 'qr_attendance'>('qr_portal');
  const [includeParentCode, setIncludeParentCode] = useState(true);

  const targetStudents = useMemo(() => {
    if (selectedGroupId === 'all') return activeStudents;
    return activeStudents.filter((s) => s.groupIds.includes(selectedGroupId));
  }, [activeStudents, selectedGroupId]);

  const origin = getShareableAppOrigin();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="w-full max-w-6xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] print:max-h-none print:border-0 print:shadow-none">
        {/* Controls Header (Hidden on Print) */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/70 no-print">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <CreditCard className="w-5 h-5 text-[#C89B3C]" />
              <span>طباعة كارنيهات الطلاب المجمّعة (A4 — مع رمز QR)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              بطاقات جاهزة للطباعة والقص لجميع طلاب المجموعة ({targetStudents.length} بطاقة)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
            >
              <option value="all">كل الطلاب النشطين ({activeStudents.length})</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({activeStudents.filter((s) => s.groupIds.includes(g.id)).length})
                </option>
              ))}
            </select>

            <select
              value={cardMode}
              onChange={(e) => setCardMode(e.target.value as 'qr_portal' | 'qr_attendance')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
            >
              <option value="qr_portal">QR دخول البوابة الذكي + الكود</option>
              <option value="qr_attendance">QR الحضور السريع (كود الطالب)</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={includeParentCode}
                onChange={(e) => setIncludeParentCode(e.target.checked)}
              />
              <span>إظهار كود ولي الأمر</span>
            </label>

            <button
              type="button"
              disabled={targetStudents.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-[#D4AF37] px-4 py-2 font-bold disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الكارنيهات (A4 / PDF)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-slate-100 dark:bg-slate-950/60 print:bg-white print:p-0 print:overflow-visible">
          {targetStudents.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-400">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p>لا يوجد طلاب في هذه المجموعة لطباعة كارنيهات لهم.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3">
              {targetStudents.map((stu) => {
                const groupNames = stu.groupIds
                  .map((gid) => groups.find((g) => g.id === gid)?.name)
                  .filter(Boolean)
                  .join(' · ');
                const qrValue =
                  cardMode === 'qr_portal' && stu.studentCode
                    ? `${origin}/?code=${encodeURIComponent(stu.studentCode)}`
                    : stu.studentCode || stu.id;
                const refCode = getStudentReferralCode(stu);

                return (
                  <div
                    key={stu.id}
                    className="break-inside-avoid rounded-2xl border-2 border-[#0A192F] bg-white text-slate-900 overflow-hidden shadow-sm print:shadow-none flex flex-col justify-between"
                  >
                    {/* Navy & Gold Top Strip */}
                    <div className="bg-[#0A192F] text-white px-4 py-2.5 flex items-center justify-between gap-2 border-b-2 border-[#C89B3C]">
                      <div className="min-w-0">
                        <p className="text-[10px] text-[#D4AF37] font-bold tracking-wide">
                          بطاقة الطالب الرسمية
                        </p>
                        <p className="text-xs font-display font-bold truncate">{teacherName}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C]/20 border border-[#C89B3C]/50 px-2 py-0.5 text-[10px] font-mono text-[#D4AF37] shrink-0">
                        <QrCode className="w-3 h-3" />
                        <span>ID CARD</span>
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">اسم الطالب</span>
                          <p className="text-sm font-display font-bold text-[#0A192F] truncate">
                            {stu.fullName}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className="text-[10px] text-slate-400 block">الصف الدراسي</span>
                            <span className="font-semibold text-slate-700 truncate block">{stu.grade}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">النظام</span>
                            <span className="font-semibold text-slate-700 truncate block">{stu.system}</span>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">المجموعة</span>
                          <span className="text-[11px] font-bold text-[#9A721C] truncate block">
                            {groupNames || 'عام'}
                          </span>
                        </div>
                        <div className="pt-1 flex flex-wrap items-center gap-2 text-[10px] font-mono tabular-nums">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold text-[#0A192F]">
                            كود الطالب: {stu.studentCode || stu.id.slice(-6)}
                          </span>
                          {includeParentCode && stu.parentCode && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-bold text-amber-900">
                              ولي الأمر: {stu.parentCode}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* QR Container */}
                      <div className="shrink-0 flex flex-col items-center gap-1 p-2 rounded-xl border border-slate-200 bg-slate-50">
                        <QrCodeSvg value={qrValue} size={78} />
                        <span className="text-[9px] font-mono font-bold text-slate-500">
                          {refCode}
                        </span>
                      </div>
                    </div>

                    {/* Footer Strip */}
                    <div className="px-4 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                      <span>امسح الرمز للحضور السريع أو فتح بوابة الطالب</span>
                      <span className="font-mono font-bold text-[#0A192F]" dir="ltr">
                        {stu.studentPhone || stu.parentPhone || ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
