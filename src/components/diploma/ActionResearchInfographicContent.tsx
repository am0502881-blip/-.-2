import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  RotateCcw,
  RotateCw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ACTION_RESEARCH_BOOKLET_META,
  ACTION_RESEARCH_BOOKLET_PAGES,
  AR_CYCLE_STEPS,
  AR_EXAM_TRAPS,
  AR_INVOLVEMENT_LEVELS,
  AR_PARTICIPATORY_TYPES,
  AR_PARTICIPATORY_VS_TRADITIONAL,
  AR_QUANT_VS_QUAL,
  type ActionResearchBookletPageEntry,
} from '../../data/actionResearchBookletPages';
import { ACTION_RESEARCH_COURSE_NAME } from '../../data/actionResearchQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface ActionResearchBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface ActionResearchInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: ActionResearchBranding;
  activeTab: 'posters' | 'reference_pages';
}

const ROTATION_STEPS: Array<0 | 90 | 180 | 270> = [0, 90, 180, 270];

function stepRotation(current: 0 | 90 | 180 | 270, dir: 1 | -1): 0 | 90 | 180 | 270 {
  const idx = ROTATION_STEPS.indexOf(current);
  return ROTATION_STEPS[(idx + dir + 4) % 4];
}

// Crisp computer / Word document sheet styling (clean white paper, zero ruled lines, sharp Cairo typography)
const PRINT_SHEET_STYLE: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  fontFamily: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
};

const PRINT_HEADING_STYLE: React.CSSProperties = {
  fontFamily: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
};

const AR_POSTER_META = [
  {
    id: 'ar_poster_1',
    num: 1,
    title: 'البحث الكمي مقابل البحث الكيفي والنوعي',
    file: '01-البحث-الكمي-مقابل-الكيفي',
  },
  {
    id: 'ar_poster_2',
    num: 2,
    title: 'أنواع بحوث المعلمين التشاركية الثلاثة',
    file: '02-أنواع-بحوث-المعلمين-التشاركية',
  },
  {
    id: 'ar_poster_3',
    num: 3,
    title: 'مستويات إشراك المعلم الثلاثة في البحث التشاركي',
    file: '03-مستويات-إشراك-المعلم',
  },
  {
    id: 'ar_poster_4',
    num: 4,
    title: 'مقارنة البحث التشاركي مقابل البحث التربوي التقليدي',
    file: '04-التشاركي-مقابل-التقليدي',
  },
  {
    id: 'ar_poster_5',
    num: 5,
    title: 'مخطط دورة بحوث المعلمين التشاركية (التأمل في المنتصف)',
    file: '05-دورة-البحث-التشاركي-والتأمل',
  },
  {
    id: 'ar_poster_6',
    num: 6,
    title: 'ورقة القواعد الحاسمة وأفخاخ البابل شيت (ص 1–12)',
    file: '06-القواعد-الحاسمة-وأفخاخ-البحث-الإجرائي',
  },
];

export const ActionResearchInfographicContent: React.FC<
  ActionResearchInfographicContentProps
> = ({ ctx, branding, activeTab }) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'cover' | 'questions' | 'summary'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ACTION_RESEARCH_BOOKLET_PAGES.filter((p) => {
      if (sectionFilter !== 'all' && p.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        p.printedLabel.toLowerCase().includes(q) ||
        p.topicLabel.toLowerCase().includes(q) ||
        p.questionRange.toLowerCase().includes(q) ||
        p.summaryNote.toLowerCase().includes(q)
      );
    });
  }, [sectionFilter, searchQuery]);

  const lightboxPage: ActionResearchBookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : ACTION_RESEARCH_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  const getPageRotation = (entry: ActionResearchBookletPageEntry): 0 | 90 | 180 | 270 =>
    pageRotations[entry.pageNumber] ?? entry.defaultRotation;

  const rotateSinglePage = (entry: ActionResearchBookletPageEntry, dir: 1 | -1) => {
    setPageRotations((prev) => ({
      ...prev,
      [entry.pageNumber]: stepRotation(prev[entry.pageNumber] ?? entry.defaultRotation, dir),
    }));
  };

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      else if (e.key === 'ArrowLeft') {
        setLightboxZoom(1);
        setLightboxPageNo((prev) => (prev === null ? null : Math.min(18, prev + 1)));
      } else if (e.key === 'ArrowRight') {
        setLightboxZoom(1);
        setLightboxPageNo((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPageNo]);

  const handleDownloadPosterPng = async (posterId: string, filename: string) => {
    const el = posterRefs.current[posterId];
    if (!el) return;
    setExportingPosterId(posterId);
    try {
      const dataUrl = await toPng(el, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#FFFFFF',
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${filename}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      ctx.notify('success', `تم تحميل اللوحة «${filename}» كصورة PNG عالية الدقة!`);
    } catch {
      ctx.notify('error', 'تعذر تصدير الصورة الآن — يمكنك استخدام الطباعة أو إعادة المحاولة.');
    } finally {
      setExportingPosterId(null);
    }
  };

  const handleDownloadAllPdf = async () => {
    setExportingPdf(true);
    ctx.notify('info', `جاري تجهيز ملف PDF مطبوع للوحات ${ACTION_RESEARCH_COURSE_NAME} (6 لوحات)...`);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      let added = 0;

      for (const meta of AR_POSTER_META) {
        const el = posterRefs.current[meta.id];
        if (!el) continue;
        const dataUrl = await toPng(el, {
          cacheBust: true,
          pixelRatio: 2,
          backgroundColor: '#FFFFFF',
        });
        const imgProps = pdf.getImageProperties(dataUrl);
        const ratio = Math.min((pageW - 10) / imgProps.width, (pageH - 10) / imgProps.height);
        const renderW = imgProps.width * ratio;
        const renderH = imgProps.height * ratio;
        const x = (pageW - renderW) / 2;
        const y = (pageH - renderH) / 2;
        if (added > 0) pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', x, y, renderW, renderH);
        added += 1;
      }

      if (added === 0) throw new Error('no posters rendered');
      pdf.save('إنفوجرافيك-أصول-البحث-الإجرائي-منسق-Word.pdf');
      ctx.notify('success', `تم تحميل ملف PDF موحّد يضم ${added} لوحات منظّمة جاهزة للطباعة والمشاركة!`);
    } catch {
      ctx.notify('error', 'تعذر إنشاء ملف PDF الكامل — يمكنك تحميل كل لوحة كصورة PNG منفردة.');
    } finally {
      setExportingPdf(false);
    }
  };

  const renderPosterShell = (
    posterId: string,
    num: number,
    title: string,
    fileSlug: string,
    subtitle: string,
    children: React.ReactNode
  ) => (
    <div key={posterId} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 no-print">
        <p className="text-xs sm:text-sm font-bold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
          لوحة {num} / {AR_POSTER_META.length} — {title}
        </p>
        <button
          type="button"
          disabled={exportingPosterId === posterId || exportingPdf}
          onClick={() => void handleDownloadPosterPng(posterId, fileSlug)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] hover:opacity-95 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exportingPosterId === posterId ? 'جاري التصدير...' : 'تحميل كصورة PNG'}</span>
        </button>
      </div>

      <div
        ref={(el) => {
          posterRefs.current[posterId] = el;
        }}
        dir="rtl"
        style={PRINT_SHEET_STYLE}
        className="relative rounded-2xl border-2 border-[#0A192F] text-[#0A192F] shadow-sm overflow-hidden"
      >
        {/* Formal Word / Academic Document Header */}
        <div className="bg-[#0A192F] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b-4 border-[#C89B3C]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={branding.logoDataUrl || '/icon.svg'}
              alt="شعار المعلم"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-contain bg-white p-1 border border-[#D4AF37] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-base sm:text-lg font-bold text-[#D4AF37] leading-tight truncate">
                {branding.teacherName}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-200 leading-tight font-medium">
                {branding.roleTitle}
              </p>
            </div>
          </div>

          <div className="text-left shrink-0 space-y-0.5">
            <p className="text-xs font-bold text-[#D4AF37] tabular-nums" dir="ltr">
              {branding.phones}
            </p>
            <p className="text-[10px] text-slate-300 tabular-nums font-medium">
              {ACTION_RESEARCH_COURSE_NAME} · صفحة {num} من {AR_POSTER_META.length}
            </p>
          </div>
        </div>

        {/* Crisp Document Body */}
        <div className="px-6 sm:px-8 py-6 space-y-5 bg-white">
          <div className="border-r-4 border-[#C89B3C] pr-4 pb-3 border-b border-slate-200 flex flex-wrap items-end justify-between gap-2">
            <div className="space-y-1">
              <span className="inline-block text-[11px] font-bold text-[#9A721C] tracking-wide">
                ملخص أكاديمي منسّق (مسار 2 / 431 — 2026 م)
              </span>
              <h3
                style={PRINT_HEADING_STYLE}
                className="text-xl sm:text-2xl font-extrabold text-[#0A192F] leading-snug"
              >
                {title}
              </h3>
              <p className="text-xs sm:text-sm font-medium text-slate-600">{subtitle}</p>
            </div>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A192F] text-[#D4AF37] text-xs font-bold tabular-nums shrink-0">
              {String(num).padStart(2, '0')}
            </span>
          </div>

          <div className="space-y-4">{children}</div>
        </div>

        {/* Formal Document Footer */}
        <div className="bg-slate-50 text-[#0A192F] px-6 py-3 border-t-2 border-[#0A192F]/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-700 font-semibold">
            سلسلة الملخصات المطبوعة المنسّقة — {ACTION_RESEARCH_COURSE_NAME} (مسار 2 / 431)
          </span>
          <span className="text-[#0A192F] font-bold">
            إعداد وزميلكم: {branding.teacherName} · للتواصل:{' '}
            <span className="text-[#9A721C] tabular-nums" dir="ltr">
              {branding.phones}
            </span>
          </span>
        </div>
      </div>
    </div>
  );

  if (activeTab === 'posters') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] px-4 py-3 no-print">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-[#0A192F] dark:text-[#D4AF37]">
              6 لوحات إنفوجرافيك منظّمة بخط كمبيوتر واضح (تنسيق Word / طباعة)
            </strong>{' '}
            تلخّص كل الصفحات النظرية والجداول (ص 13–18) وأهم أفخاخ الـ 259 سؤالاً ومختومة باسمك وشعارك.
          </div>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleDownloadAllPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#D4AF37] text-[#0A192F] px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'جاري بناء الـ PDF...' : 'تحميل الـ 6 لوحات PDF واحد'}</span>
          </button>
        </div>

        {/* Quick Index */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          {AR_POSTER_META.map((p) => (
            <a
              key={p.id}
              href={`#${p.id}`}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums transition-colors"
            >
              {p.num}. {p.title.split('(')[0].trim()}
            </a>
          ))}
        </div>

        {/* Poster 1: Quantitative vs Qualitative (P.13) */}
        <div id={AR_POSTER_META[0].id}>
          {renderPosterShell(
            AR_POSTER_META[0].id,
            1,
            AR_POSTER_META[0].title,
            AR_POSTER_META[0].file,
            'المرجع: ص 13 (الملخص) وص 5 و 7 (الأسئلة) · أكثر جدول مقارنة وروداً في البابل شيت',
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="w-full text-right text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#0A192F] text-white">
                      <th className="py-3 px-4 font-bold border-l border-white/15 w-36">وجه المقارنة</th>
                      <th className="py-3 px-4 font-bold text-[#D4AF37] border-l border-white/15">
                        البحث الكمي (Quantitative)
                      </th>
                      <th className="py-3 px-4 font-bold text-emerald-300">
                        البحث الكيفي / النوعي (Qualitative)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {AR_QUANT_VS_QUAL.map((row, idx) => (
                      <tr key={row.criterion} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="py-3 px-4 font-bold text-[#0A192F] border-l border-slate-200 bg-slate-100/70">
                          {row.criterion}
                        </td>
                        <td className="py-3 px-4 text-slate-800 leading-relaxed border-l border-slate-200">
                          {row.quant}
                        </td>
                        <td className="py-3 px-4 text-slate-800 leading-relaxed">{row.qual}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-[#0A192F]">ركنا البحث التربوي الأساسيان (ص 4 و 13)</p>
                  <p className="text-slate-700 leading-relaxed">
                    1) وجود <strong>مشكلة تربوية</strong> محددة تثير التساؤل.
                    <br />
                    2) اتباع <strong>منهج علمي منظم</strong> لإيجاد حلول لها.
                  </p>
                </div>
                <div className="rounded-xl border border-[#C89B3C]/60 bg-amber-50/70 p-4 space-y-1.5">
                  <p className="font-bold text-[#0A192F]">الخصائص الأربع للبحث العلمي (ص 5 و 7 و 13)</p>
                  <p className="text-slate-800 leading-relaxed font-medium">
                    • هادف (يحل مشكلة) · • منظم (موضوعي ومنهجي) · • مضبوط (يتحكم بالمتغيرات) · • قابل للتعميم والتحقق.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Poster 2: Three Types of Participatory Teacher Research (P.15) */}
        <div id={AR_POSTER_META[1].id}>
          {renderPosterShell(
            AR_POSTER_META[1].id,
            2,
            AR_POSTER_META[1].title,
            AR_POSTER_META[1].file,
            'المرجع: ص 15 (الجدول الرئيسي) وص 9 (س 173–186) · احفظ «دور الميسر» لكل نوع',
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="w-full text-right text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#0A192F] text-white">
                      <th className="py-3 px-4 font-bold border-l border-white/15 whitespace-nowrap">
                        نوع البحث
                      </th>
                      <th className="py-3 px-4 font-bold border-l border-white/15">الأهداف</th>
                      <th className="py-3 px-4 font-bold text-[#D4AF37] border-l border-white/15">
                        دور الميسّر / الباحث الخارجي
                      </th>
                      <th className="py-3 px-4 font-bold">العلاقة بين الباحثين</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {AR_PARTICIPATORY_TYPES.map((item, idx) => (
                      <tr key={item.typeEn} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="py-3.5 px-4 font-bold text-[#0A192F] border-l border-slate-200 whitespace-nowrap">
                          {item.typeAr}
                          <span className="block text-[11px] font-normal text-slate-500" dir="ltr">
                            {item.typeEn}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-800 leading-relaxed border-l border-slate-200">
                          {item.goals}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#9A721C] leading-relaxed border-l border-slate-200">
                          {item.facilitatorRole}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">{item.relationship}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm space-y-1.5">
                <p className="font-bold text-[#0A192F]">المسميات الأربعة المترادفة لبحوث المعلمين التشاركية (ص 6 و 14):</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                  {[
                    'بحوث المعلمين التشاركية',
                    'بحوث الفعل التعاوني',
                    'بحوث العمل التشاركي',
                    'البحوث الإجرائية التشاركية',
                  ].map((label, i) => (
                    <div
                      key={label}
                      className="rounded-lg bg-white border border-slate-200 px-3 py-2 font-bold text-[#0A192F] text-center"
                    >
                      {i + 1}) {label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Poster 3: Three Levels of Teacher Involvement (P.16) */}
        <div id={AR_POSTER_META[2].id}>
          {renderPosterShell(
            AR_POSTER_META[2].id,
            3,
            AR_POSTER_META[2].title,
            AR_POSTER_META[2].file,
            'المرجع: ص 16 (الجدول السفلي) وص 1–2 (س 12–28)',
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="w-full text-right text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#0A192F] text-white">
                      <th className="py-3 px-4 font-bold border-l border-white/15 whitespace-nowrap">
                        المستوى
                      </th>
                      <th className="py-3 px-4 font-bold border-l border-white/15">
                        اختيار مشكلة البحث
                      </th>
                      <th className="py-3 px-4 font-bold border-l border-white/15">
                        المشاركة في بناء البحث
                      </th>
                      <th className="py-3 px-4 font-bold text-[#D4AF37]">
                        الوعي بالنتائج واستخدامها
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {AR_INVOLVEMENT_LEVELS.map((row, idx) => (
                      <tr key={row.level} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="py-3.5 px-4 font-bold text-[#0A192F] border-l border-slate-200 whitespace-nowrap">
                          {row.level}
                        </td>
                        <td className="py-3.5 px-4 text-slate-800 leading-relaxed border-l border-slate-200">
                          {row.problemChoice}
                        </td>
                        <td className="py-3.5 px-4 text-slate-800 leading-relaxed border-l border-slate-200">
                          {row.researchBuild}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#0A192F] leading-relaxed">
                          {row.usingResults}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs sm:text-sm text-slate-800 space-y-1">
                <p className="font-bold text-[#0A192F]">خلاصة سريعة للامتحان:</p>
                <p>
                  • مشاركة المعلمين في البحث التربوي التقليدي تتركز غالباً ضمن <strong>المستوى الأول</strong> (س 28).
                  <br />
                  • في <strong>المستوى الثاني</strong> تبقى الكلمة الأخيرة والقرار للباحث الخارجي (س 20 خطأ / س 21 صح).
                  <br />
                  • في <strong>المستوى الثالث</strong> فقط يكون المعلم شريكاً كاملاً ويستثمر النتائج في تحسين تدريسه (س 24–27).
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Poster 4: Participatory vs Traditional Research (P.16) */}
        <div id={AR_POSTER_META[3].id}>
          {renderPosterShell(
            AR_POSTER_META[3].id,
            4,
            AR_POSTER_META[3].title,
            AR_POSTER_META[3].file,
            'المرجع: ص 16 (الجدول العلوي) وص 9–11 (س 187–244) · قلب الامتحان!',
            <div className="overflow-x-auto rounded-xl border border-slate-300">
              <table className="w-full text-right text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#0A192F] text-white">
                    <th className="py-3 px-4 font-bold border-l border-white/15 whitespace-nowrap w-40">
                      وجه المقارنة
                    </th>
                    <th className="py-3 px-4 font-bold text-[#D4AF37] border-l border-white/15">
                      بحث المعلم التشاركي (الإجرائي)
                    </th>
                    <th className="py-3 px-4 font-bold text-slate-200">
                      البحث التربوي التقليدي (الأكاديمي)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {AR_PARTICIPATORY_VS_TRADITIONAL.map((row, idx) => (
                    <tr key={row.aspect} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="py-2.5 px-4 font-bold text-[#0A192F] border-l border-slate-200 bg-slate-100/70">
                        {row.aspect}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 leading-relaxed border-l border-slate-200">
                        {row.participatory}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 leading-relaxed">
                        {row.traditional}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Poster 5: Spiral Cycle Diagram with Reflection in the Center (P.17-18) */}
        <div id={AR_POSTER_META[4].id}>
          {renderPosterShell(
            AR_POSTER_META[4].id,
            5,
            AR_POSTER_META[4].title,
            AR_POSTER_META[4].file,
            'المرجع: ص 17 (المخطط الدائري) وص 18 (الشرح) وص 12 (س 245–259)',
            <div className="space-y-5">
              {/* Crisp Vector SVG Diagram mirroring Page 17 exactly in clean print quality */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col items-center">
                <svg
                  viewBox="0 0 640 310"
                  className="w-full max-w-2xl h-auto"
                  role="img"
                  aria-label="مخطط دورة بحوث المعلمين التشاركية مع التأمل في الوسط"
                >
                  <defs>
                    <marker
                      id="arArrow"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M0,0 L8,4 L0,8 Z" fill="#0A192F" />
                    </marker>
                  </defs>
                  {/* Outer Spiral / Cycle Ring */}
                  <ellipse
                    cx="320"
                    cy="155"
                    rx="210"
                    ry="112"
                    fill="none"
                    stroke="#C89B3C"
                    strokeWidth="3"
                    strokeDasharray="6 4"
                  />
                  {/* Cycle Directional Arrows */}
                  <path d="M 380 46 Q 480 56 508 112" fill="none" stroke="#0A192F" strokeWidth="2" markerEnd="url(#arArrow)" />
                  <path d="M 510 198 Q 470 250 385 262" fill="none" stroke="#0A192F" strokeWidth="2" markerEnd="url(#arArrow)" />
                  <path d="M 255 262 Q 165 250 132 198" fill="none" stroke="#0A192F" strokeWidth="2" markerEnd="url(#arArrow)" />
                  <path d="M 132 112 Q 165 58 258 46" fill="none" stroke="#0A192F" strokeWidth="2" markerEnd="url(#arArrow)" />
                  {/* Inward Connectors to Central Reflection */}
                  <line x1="320" y1="68" x2="320" y2="112" stroke="#0A192F" strokeWidth="1.8" markerEnd="url(#arArrow)" />
                  <line x1="320" y1="242" x2="320" y2="198" stroke="#0A192F" strokeWidth="1.8" markerEnd="url(#arArrow)" />
                  <line x1="170" y1="155" x2="232" y2="155" stroke="#0A192F" strokeWidth="1.8" markerEnd="url(#arArrow)" />
                  <line x1="470" y1="155" x2="408" y2="155" stroke="#0A192F" strokeWidth="1.8" markerEnd="url(#arArrow)" />

                  {/* Top Box: التخطيط */}
                  <rect x="255" y="18" width="130" height="48" rx="10" fill="#0A192F" />
                  <text x="320" y="48" textAnchor="middle" fill="#D4AF37" fontSize="16" fontWeight="700">
                    1. التخطيط
                  </text>

                  {/* Right Box: الإجراء */}
                  <rect x="472" y="131" width="130" height="48" rx="10" fill="#0A192F" />
                  <text x="537" y="161" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="700">
                    2. الإجراء
                  </text>

                  {/* Bottom Box: الملاحظة */}
                  <rect x="255" y="244" width="130" height="48" rx="10" fill="#0A192F" />
                  <text x="320" y="274" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="700">
                    3. الملاحظة
                  </text>

                  {/* Left Box: التحليل */}
                  <rect x="38" y="131" width="130" height="48" rx="10" fill="#0A192F" />
                  <text x="103" y="161" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="700">
                    4. التحليل
                  </text>

                  {/* Center Hub: التأمل */}
                  <rect x="236" y="114" width="168" height="82" rx="14" fill="#C89B3C" stroke="#0A192F" strokeWidth="2.5" />
                  <text x="320" y="149" textAnchor="middle" fill="#0A192F" fontSize="19" fontWeight="800">
                    التأمل
                  </text>
                  <text x="320" y="176" textAnchor="middle" fill="#0A192F" fontSize="13" fontWeight="700">
                    (قبل وأثناء وبعد كل خطوة)
                  </text>
                </svg>
                <p className="text-[11px] font-semibold text-slate-600 mt-1 text-center">
                  رسم توضيحي منسّق: العملية حلزونية وليست خطية — قد يعود المعلم لأي خطوة سابقة عند الحاجة لبيانات إضافية.
                </p>
              </div>

              {/* 4 Step Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {AR_CYCLE_STEPS.map((step) => (
                  <div
                    key={step.num}
                    className="rounded-xl border border-slate-300 bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0A192F] text-[#D4AF37] text-xs font-bold tabular-nums shrink-0">
                        {step.num}
                      </span>
                      <h4 className="text-sm font-bold text-[#0A192F]">{step.title}</h4>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                      {step.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-1.5">
                          <span className="text-[#C89B3C] font-bold">•</span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Poster 6: Decisive Rules & Bubble Sheet Traps */}
        <div id={AR_POSTER_META[5].id}>
          {renderPosterShell(
            AR_POSTER_META[5].id,
            6,
            AR_POSTER_META[5].title,
            AR_POSTER_META[5].file,
            'ورقة المراجعة النهائية — أهم التمييزات اللفظية والتنبيه المطبعي (س 219)',
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {AR_EXAM_TRAPS.map((t) => (
                  <div
                    key={t.badge}
                    className="rounded-xl border border-slate-300 bg-slate-50/80 p-3.5 space-y-1.5"
                  >
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.badge}</span>
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-[#0A192F] leading-snug">
                      {t.statement}
                    </p>
                    <p className="text-xs font-bold text-emerald-800">{t.answer}</p>
                    <p className="text-[11px] text-slate-600">{t.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // TAB 2: Ordered 19 Original Photos (Cover + P1–P12 Questions + P13–P18 Summary Pages)
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0A192F] dark:text-white">
              {ACTION_RESEARCH_BOOKLET_META.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ACTION_RESEARCH_BOOKLET_META.subtitle} — مرتّبة بالكامل: الغلاف ثم ص 1–12 (259 سؤالاً) ثم ص 13–18 (الملخص النظري) بإجمالي 19 صورة معدولة رأسياً.
            </p>
          </div>
          <div className="relative min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم الصفحة أو الموضوع..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-8 pl-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              ['all', 'الكل (19)'],
              ['cover', 'الغلاف (1)'],
              ['questions', 'الأسئلة (ص 1–12)'],
              ['summary', 'الملخص النظري (ص 13–18)'],
            ] as Array<['all' | 'cover' | 'questions' | 'summary', string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSectionFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                sectionFilter === key
                  ? 'bg-[#0A192F] text-[#D4AF37] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Ordered Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filteredPages.map((entry) => {
          const rot = getPageRotation(entry);
          const isSideways = rot === 90 || rot === 270;
          const isBroken = brokenImages[entry.pageNumber];
          return (
            <article
              key={entry.pageNumber}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#0A192F] text-white text-xs">
                <span className="font-bold text-[#D4AF37]">{entry.printedLabel}</span>
                <span className="text-[11px] text-slate-200 tabular-nums">{entry.questionRange}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLightboxZoom(1);
                  setLightboxPageNo(entry.pageNumber);
                }}
                className="relative aspect-[3/4] w-full bg-slate-100 dark:bg-slate-950 overflow-hidden group"
                title={`تكبير ${entry.printedLabel}`}
              >
                {isBroken ? (
                  <p className="absolute inset-0 flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                    تعذر تحميل الصورة
                  </p>
                ) : (
                  <img
                    src={entry.imagePath}
                    alt={`${ACTION_RESEARCH_COURSE_NAME} — ${entry.printedLabel}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    style={
                      isSideways
                        ? {
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            width: '133.34%',
                            height: '75%',
                            maxWidth: 'none',
                            maxHeight: 'none',
                            transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                            objectFit: 'contain',
                          }
                        : {
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            transform: `rotate(${rot}deg)`,
                            objectFit: 'contain',
                          }
                    }
                    onError={() =>
                      setBrokenImages((prev) => ({ ...prev, [entry.pageNumber]: true }))
                    }
                    className="transition-transform duration-200"
                  />
                )}
              </button>

              <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#0A192F] dark:text-white">
                    {entry.topicLabel}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {entry.summaryNote}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => rotateSinglePage(entry, -1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="تدوير يسار"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateSinglePage(entry, 1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="تدوير يمين"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxZoom(1);
                      setLightboxPageNo(entry.pageNumber);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-[11px] font-bold"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>عرض وتكبير</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Lightbox Modal */}
      {lightboxPage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col"
          dir="rtl"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#0A192F] text-white border-b border-[#C89B3C]/40">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#D4AF37]">
                {ACTION_RESEARCH_COURSE_NAME} — {lightboxPage.printedLabel} ({lightboxPage.questionRange})
              </p>
              <p className="text-[11px] text-slate-300">{lightboxPage.topicLabel}</p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 2 ? 1.5 : 1))}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                title="تصغير"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold tabular-nums px-1.5">{lightboxZoom}x</span>
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 1 ? 1.5 : 2))}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                title="تكبير"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => rotateSinglePage(lightboxPage, -1)}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                title="تدوير يسار"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => rotateSinglePage(lightboxPage, 1)}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                title="تدوير يمين"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxPageNo(null)}
                className="p-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 mr-1"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto flex items-center justify-center p-4">
            {(() => {
              const rot = getPageRotation(lightboxPage);
              const isSideways = rot === 90 || rot === 270;
              return (
                <img
                  src={lightboxPage.imagePath}
                  alt={`${ACTION_RESEARCH_COURSE_NAME} — ${lightboxPage.printedLabel}`}
                  referrerPolicy="no-referrer"
                  style={{
                    transform: `rotate(${rot}deg) scale(${lightboxZoom})`,
                    maxWidth: isSideways ? '74vh' : '86vw',
                    maxHeight: isSideways ? '86vw' : '74vh',
                  }}
                  className="object-contain transition-transform duration-200 rounded-lg bg-white"
                />
              );
            })()}
          </div>

          <div className="flex items-center justify-between px-4 py-3 bg-[#0A192F] text-white border-t border-white/10">
            <button
              type="button"
              disabled={lightboxPage.pageNumber <= 0}
              onClick={() => {
                setLightboxZoom(1);
                setLightboxPageNo((prev) => (prev === null ? null : Math.max(0, prev - 1)));
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-bold disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
              <span>السابقة</span>
            </button>
            <span className="text-xs font-bold text-[#D4AF37] tabular-nums">
              {lightboxPage.pageNumber + 1} / {ACTION_RESEARCH_BOOKLET_PAGES.length}
            </span>
            <button
              type="button"
              disabled={lightboxPage.pageNumber >= 18}
              onClick={() => {
                setLightboxZoom(1);
                setLightboxPageNo((prev) => (prev === null ? null : Math.min(18, prev + 1)));
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-bold disabled:opacity-40"
            >
              <span>التالية</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
