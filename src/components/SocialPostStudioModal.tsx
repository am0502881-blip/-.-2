import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Award, Calendar, Download, Loader2, Megaphone, Sparkles, Trophy, X } from 'lucide-react';
import type { ExamAttempt, Group, ScheduleSlot, Student } from '../types';

type PostTemplateId = 'top_students' | 'schedule' | 'enrollment' | 'congrats';
type PostAspect = 'square' | 'story';

interface SocialPostStudioModalProps {
  open: boolean;
  onClose: () => void;
  teacherName?: string;
  phone?: string;
  students?: Student[];
  attempts?: ExamAttempt[];
  groups?: Group[];
  schedule?: ScheduleSlot[];
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SocialPostStudioModal: React.FC<SocialPostStudioModalProps> = ({
  open,
  onClose,
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  phone = '',
  students = [],
  attempts = [],
  groups = [],
  schedule = [],
  notify,
}) => {
  const [template, setTemplate] = useState<PostTemplateId>('top_students');
  const [aspect, setAspect] = useState<PostAspect>('square');
  const [headline, setHeadline] = useState('أوائل الشهر — أبطال التميز والتفوق');
  const [subtitle, setSubtitle] = useState('فخورون بمجهودكم المستمر والتزامكم نحو الدرجات النهائية');
  const [footerTag, setFooterTag] = useState('للحجز والاستفسار والتواصل المباشر');
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const top3 = useMemo(() => {
    const map = new Map<string, { name: string; grade: string; pct: number }>();
    const stuById = new Map(students.map((s) => [s.id, s]));
    attempts.forEach((a) => {
      if (!a.maxScore || a.maxScore <= 0) return;
      const pct = Math.round(((a.totalScore ?? 0) / a.maxScore) * 100);
      const stu = stuById.get(a.studentId);
      const prev = map.get(a.studentId);
      if (!prev || pct > prev.pct) {
        map.set(a.studentId, {
          name: a.studentName || stu?.fullName || 'طالب متميز',
          grade: stu?.grade || '',
          pct,
        });
      }
    });
    const list = Array.from(map.values()).sort((a, b) => b.pct - a.pct).slice(0, 3);
    if (list.length > 0) return list;
    return students
      .filter((s) => !s.isArchived)
      .slice(0, 3)
      .map((s) => ({ name: s.fullName, grade: s.grade, pct: 100 }));
  }, [attempts, students]);

  const scheduleRows = useMemo(() => {
    const gMap = new Map(groups.map((g) => [g.id, g.name]));
    return schedule.slice(0, 5).map((sl) => ({
      group: gMap.get(sl.groupId) || 'مجموعة متميزة',
      day: sl.dayOfWeek,
      time: `${sl.startTime} - ${sl.endTime}`,
    }));
  }, [schedule, groups]);

  if (!open) return null;

  const switchTemplate = (id: PostTemplateId) => {
    setTemplate(id);
    if (id === 'top_students') {
      setHeadline('أوائل الشهر — أبطال التميز والتفوق');
      setSubtitle('فخورون بمجهودكم المستمر والتزامكم نحو الدرجات النهائية');
    } else if (id === 'schedule') {
      setHeadline('جدول مواعيد المجموعات الجديدة');
      setSubtitle('احجز مكانك الآن — أعداد محدودة لضمان أعلى مستوى متابعة');
    } else if (id === 'enrollment') {
      setHeadline('فتح باب الحجز للترم الجديد');
      setSubtitle('شرح مبسّط · مذكرات إنفوجرافيك كاملة · متابعة يومية لولي الأمر');
    } else {
      setHeadline('ألف مبروك النجاح والتفوق الباهر');
      setSubtitle('لكل مجتهد نصيب — خطوة جديدة نحو القمة وتحقيق الحلم');
    }
  };

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(canvasRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: '#0A192F',
      });
      const a = document.createElement('a');
      a.download = `بوست_${template}_${aspect}.png`;
      a.href = dataUrl;
      a.click();
      notify?.('success', 'تم تنزيل تصميم السوشيال ميديا بجودة عالية PNG!');
    } catch {
      notify?.('error', 'تعذر تنزيل الصورة الآن — حاول مرة أخرى.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-4"
      >
        <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                استوديو منشورات السوشيال ميديا والتكريم
              </h3>
              <p className="text-[11px] text-slate-300">
                تصميمات فاخرة جاهزة للنشر على فيسبوك وإنستجرام وستوري واتساب بضغطة واحدة
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-4 py-2 text-xs font-black whitespace-nowrap disabled:opacity-60"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{exporting ? 'جاري التصدير...' : 'تنزيل PNG جاهز للنشر'}</span>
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

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-600 dark:text-slate-300">اختر نوع المنشور</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'top_students' as const, label: 'أوائل الشهر', icon: Trophy },
                  { id: 'schedule' as const, label: 'مواعيد المجموعات', icon: Calendar },
                  { id: 'enrollment' as const, label: 'إعلان فتح الحجز', icon: Megaphone },
                  { id: 'congrats' as const, label: 'تهنئة نجاح وتكريم', icon: Award },
                ].map((it) => {
                  const Icon = it.icon;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => switchTemplate(it.id)}
                      className={`rounded-xl border p-2.5 flex items-center gap-2 font-bold transition ${
                        template === it.id
                          ? 'bg-[#0A192F] text-[#FDE68A] border-[#C89B3C]'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      <span>{it.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-slate-600 dark:text-slate-300">المقاس</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAspect('square')}
                  className={`rounded-xl border py-2 font-bold ${
                    aspect === 'square'
                      ? 'bg-[#C89B3C]/20 border-[#C89B3C] text-[#0A192F] dark:text-[#FDE68A]'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  بوست مربع (فيسبوك / إنستا)
                </button>
                <button
                  type="button"
                  onClick={() => setAspect('story')}
                  className={`rounded-xl border py-2 font-bold ${
                    aspect === 'story'
                      ? 'bg-[#C89B3C]/20 border-[#C89B3C] text-[#0A192F] dark:text-[#FDE68A]'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  ستوري طولي (واتساب / ريلز)
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">العنوان الرئيسي</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الوصف المختصر</label>
              <textarea
                rows={2}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">عبارة التذييل</label>
              <input
                type="text"
                value={footerTag}
                onChange={(e) => setFooterTag(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
              />
            </div>
          </div>

          {/* Live High-Craft Preview */}
          <div className="lg:col-span-7 flex justify-center">
            <div
              ref={canvasRef}
              dir="rtl"
              className={`relative overflow-hidden rounded-3xl border-4 border-[#D4AF37] bg-gradient-to-br from-[#061224] via-[#0A192F] to-[#13294B] text-white p-8 flex flex-col justify-between shadow-2xl ${
                aspect === 'square' ? 'w-full max-w-[460px] aspect-square' : 'w-full max-w-[340px] aspect-[9/16]'
              }`}
            >
              {/* Header Brand */}
              <div className="text-center space-y-1.5 border-b border-[#D4AF37]/30 pb-4">
                <div className="text-xs font-bold text-[#FDE68A] tracking-wide">{teacherName}</div>
                <h2 className={`${aspect === 'square' ? 'text-2xl' : 'text-xl'} font-black text-white leading-snug`}>
                  {headline}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">{subtitle}</p>
              </div>

              {/* Dynamic Body */}
              <div className="my-auto py-4">
                {template === 'top_students' && (
                  <div className="space-y-2.5">
                    {top3.length === 0 ? (
                      <div className="text-center text-xs text-slate-300">أضف طلاباً أو درجات لعرض لوحة الشرف</div>
                    ) : (
                      top3.map((st, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-[#D4AF37]/40 bg-white/10 px-4 py-3 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[#D4AF37] text-[#0A192F] font-black text-sm flex items-center justify-center shrink-0 tabular-nums">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-black text-sm truncate">{st.name}</div>
                              {st.grade && <div className="text-[11px] text-slate-300 truncate">{st.grade}</div>}
                            </div>
                          </div>
                          <span className="text-base font-black text-emerald-300 tabular-nums shrink-0">{st.pct}%</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {template === 'schedule' && (
                  <div className="space-y-2">
                    {scheduleRows.length === 0 ? (
                      <div className="text-center text-xs text-slate-300">أضف مواعيدك في الجدول لتظهر هنا تلقائياً</div>
                    ) : (
                      scheduleRows.map((row, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-[#D4AF37]/30 bg-white/10 px-3.5 py-2.5 flex items-center justify-between text-xs font-bold"
                        >
                          <span className="truncate">{row.group}</span>
                          <span className="text-[#FDE68A] tabular-nums shrink-0">{row.day} · {row.time}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {(template === 'enrollment' || template === 'congrats') && (
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/10 p-5 text-center space-y-2.5">
                    {template === 'enrollment' ? (
                      <>
                        <div className="text-sm font-black text-[#FDE68A]">مميزات الدراسة معنا</div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          • مذكرات إنفوجرافيك كاملة منظمة وسهلة الحفظ
                          <br />• امتحانات دورية بتصحيح فوري وتقارير لولي الأمر
                          <br />• حصص تعويضية ومراجعات ذكية ليلة الامتحان
                        </p>
                      </>
                    ) : (
                      <>
                        <Award className="w-12 h-12 mx-auto text-[#D4AF37]" />
                        <div className="text-base font-black text-[#FDE68A]">فخر المنصة دائماً</div>
                        <p className="text-xs text-slate-200">
                          مع تمنياتنا بدوام التفوق والنجاح في جميع المراحل الدراسية
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-[#D4AF37]/30 pt-3 text-center space-y-0.5">
                <div className="text-[11px] font-bold text-[#FDE68A]">{footerTag}</div>
                {phone && <div className="text-sm font-black tracking-wider tabular-nums font-mono">{phone}</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
