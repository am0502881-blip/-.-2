import React, { useMemo, useState } from 'react';
import { Copy, Link2, MessageCircle, Search, Users, X } from 'lucide-react';
import type { Student } from '../types';
import { copyTextSafely, getShareableAppOrigin } from '../lib/clipboard';
import { buildWhatsAppUrl, isRealWhatsAppPhone } from '../lib/whatsapp';
import { QrCodeSvg } from './QrCodeSvg';

interface ParentQuickLinkModalProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  teacherName?: string;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ParentQuickLinkModal: React.FC<ParentQuickLinkModalProps> = ({
  open,
  onClose,
  students,
  teacherName = 'الأستاذ أحمد أبو',
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [qrStudentId, setQrStudentId] = useState<string | null>(null);

  const origin = getShareableAppOrigin();

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => !s.isArchived)
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          (s.grade || '').toLowerCase().includes(q) ||
          (s.parentPhone || '').includes(q)
        );
      })
      .map((s) => {
        const code = s.parentCode || s.studentCode || '';
        const url = code ? `${origin}/?code=${encodeURIComponent(code)}` : origin;
        const message = `السلام عليكم ولي أمر الطالب/ة ${s.fullName}، معكم ${teacherName}. لمتابعة حضور الطالب ودرجاته ومواعيده ومصاريفه مباشرة وبضغطة واحدة، اضغط على رابط المتابعة السريع:\n${url}${code ? `\nكود الدخول المباشر: ${code}` : ''}`;
        return { student: s, code, url, message };
      });
  }, [students, search, origin, teacherName]);

  if (!open) return null;

  const qrTarget = rows.find((r) => r.student.id === qrStudentId) || null;

  const copyAllLinks = async () => {
    const text = rows
      .map(
        (r, i) =>
          `${i + 1}. ولي أمر ${r.student.fullName} (${r.student.grade}) — ${r.url}${
            r.code ? ` | كود: ${r.code}` : ''
          }`
      )
      .join('\n');
    const ok = await copyTextSafely(`روابط المتابعة السريعة لأولياء الأمور:\n${text}`);
    notify(ok ? 'success' : 'error', ok ? 'تم نسخ جميع روابط أولياء الأمور!' : 'تعذر النسخ الآن.');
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
            <Users className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                روابط المتابعة السريعة لأولياء الأمور ({rows.length})
              </h3>
              <p className="text-[11px] text-slate-300">
                رابط خاص ومباشر لكل ولي أمر لمتابعة الحضور والدرجات والمصاريف بدون تعقيد
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => void copyAllLinks()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3 py-1.5 text-xs font-black whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ الكل</span>
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الطالب أو الصف أو رقم ولي الأمر..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 font-bold"
            />
          </div>

          {qrTarget && (
            <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/50 dark:bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="bg-white p-2 rounded-xl border border-slate-200 shrink-0">
                  <QrCodeSvg value={qrTarget.url} size={96} />
                </div>
                <div className="space-y-1">
                  <div className="font-black text-sm text-[#0A192F] dark:text-[#FDE68A]">
                    باركود متابعة ولي أمر: {qrTarget.student.fullName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                    {qrTarget.code || 'رابط عام'}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    يمسح ولي الأمر الكود بكاميرا الهاتف للدخول فوراً إلى بوابة المتابعة.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrStudentId(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold"
              >
                إخفاء QR
              </button>
            </div>
          )}

          <div className="space-y-2 max-h-[55vh] overflow-y-auto">
            {rows.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-bold">
                لا يوجد طلاب مطابقون للبحث.
              </div>
            ) : (
              rows.map((r) => {
                const phone = r.student.parentPhone || r.student.studentPhone || '';
                const hasPhone = isRealWhatsAppPhone(phone);
                return (
                  <div
                    key={r.student.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-[#0A192F] dark:text-white truncate">
                        {r.student.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {r.student.grade} {r.code ? `· كود ولي الأمر: ${r.code}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQrStudentId(r.student.id)}
                        className="rounded-lg border border-[#C89B3C]/60 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-[#0A192F] dark:text-[#FDE68A]"
                      >
                        عرض QR
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafely(r.url);
                          notify(ok ? 'success' : 'error', ok ? 'تم نسخ رابط المتابعة السريع!' : 'تعذر النسخ.');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>نسخ الرابط</span>
                      </button>
                      {hasPhone && (
                        <a
                          href={buildWhatsAppUrl(phone, r.message)}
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
