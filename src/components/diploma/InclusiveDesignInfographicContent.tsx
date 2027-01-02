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
  IID_CORE_CONCEPTS,
  IID_EXAM_TRAPS,
  IID_MASLOW_AND_MOTIVES,
  IID_PRACTICE_TYPES,
  IID_THEORIES_COMPARISON,
  INCLUSIVE_DESIGN_BOOKLET_META,
  INCLUSIVE_DESIGN_BOOKLET_PAGES,
  type InclusiveDesignBookletPageEntry,
} from '../../data/inclusiveDesignBookletPages';
import { INCLUSIVE_DESIGN_COURSE_NAME } from '../../data/inclusiveDesignQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface InclusiveDesignBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface InclusiveDesignInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: InclusiveDesignBranding;
  activeTab: 'posters' | 'reference_pages';
}

const ROTATION_STEPS: Array<0 | 90 | 180 | 270> = [0, 90, 180, 270];

function stepRotation(current: 0 | 90 | 180 | 270, dir: 1 | -1): 0 | 90 | 180 | 270 {
  const idx = ROTATION_STEPS.indexOf(current);
  return ROTATION_STEPS[(idx + dir + 4) % 4];
}

const PRINT_SHEET_STYLE: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  fontFamily: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
};

const PRINT_HEADING_STYLE: React.CSSProperties = {
  fontFamily: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
};

const IID_POSTER_META = [
  { id: 'iid_poster_1', num: 1, title: 'المفاهيم الأساسية الأربعة ومنحنى التعلّم (X × Y)', file: '01-المفاهيم-الأساسية-ومنحنى-التعلم' },
  { id: 'iid_poster_2', num: 2, title: 'أنواع الممارسة الأربعة وتأثيرها على التعلّم', file: '02-أنواع-الممارسة-الأربعة' },
  { id: 'iid_poster_3', num: 3, title: 'هرم ماسلو للدوافع والعلاقة بين الحافز والباعث', file: '03-هرم-ماسلو-والدوافع' },
  { id: 'iid_poster_4', num: 4, title: 'مقارنة شاملة للنظريات الخمس (السلوكية والمعرفية)', file: '04-مقارنة-نظريات-التعلم-الخمس' },
  { id: 'iid_poster_5', num: 5, title: 'شروط الاقتران والاسترجاع وجداول التعزيز', file: '05-شروط-الاقتران-والاسترجاع-والتعزيز' },
  { id: 'iid_poster_6', num: 6, title: 'ورقة القواعد الحاسمة وفخاخ الامتحان (ص 1 + ص 6–20)', file: '06-فخاخ-تصميم-التعليم-الشامل' },
];

export const InclusiveDesignInfographicContent: React.FC<InclusiveDesignInfographicContentProps> = ({
  ctx,
  branding,
  activeTab,
}) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'cover' | 'training' | 'summary' | 'tf' | 'mcq'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INCLUSIVE_DESIGN_BOOKLET_PAGES.filter((p) => {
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

  const lightboxPage: InclusiveDesignBookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : INCLUSIVE_DESIGN_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      if (e.key === 'ArrowLeft') {
        setLightboxPageNo((prev) =>
          prev === null ? null : Math.min(INCLUSIVE_DESIGN_BOOKLET_PAGES.length - 1, prev + 1)
        );
      }
      if (e.key === 'ArrowRight') {
        setLightboxPageNo((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPageNo]);

  const getRotation = (p: InclusiveDesignBookletPageEntry): 0 | 90 | 180 | 270 =>
    pageRotations[p.pageNumber] ?? p.defaultRotation;

  const rotatePage = (pageNum: number, fallback: 0 | 90 | 180 | 270, dir: 1 | -1) => {
    setPageRotations((prev) => ({
      ...prev,
      [pageNum]: stepRotation(prev[pageNum] ?? fallback, dir),
    }));
  };

  const handleDownloadPosterPng = async (posterId: string, fileName: string) => {
    const node = posterRefs.current[posterId];
    if (!node) return;
    setExportingPosterId(posterId);
    try {
      const dataUrl = await toPng(node, { pixelRatio: 2.5, backgroundColor: '#FFFFFF', cacheBust: true });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${fileName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      ctx.notify('success', `تم تحميل اللوحة: ${fileName}`);
    } catch {
      ctx.notify('error', 'تعذر تصدير الصورة حالياً.');
    } finally {
      setExportingPosterId(null);
    }
  };

  const handleExportAllPdf = async () => {
    setExportingPdf(true);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      let first = true;
      for (const meta of IID_POSTER_META) {
        const node = posterRefs.current[meta.id];
        if (!node) continue;
        const imgData = await toPng(node, { pixelRatio: 2, backgroundColor: '#FFFFFF', cacheBust: true });
        const imgProps = pdf.getImageProperties(imgData);
        const ratio = Math.min((pageW - 12) / imgProps.width, (pageH - 12) / imgProps.height);
        const drawW = imgProps.width * ratio;
        const drawH = imgProps.height * ratio;
        if (!first) pdf.addPage();
        first = false;
        pdf.addImage(imgData, 'PNG', (pageW - drawW) / 2, (pageH - drawH) / 2, drawW, drawH);
      }
      pdf.save('انفوجرافيك-تصميم-التعليم-الشامل-كامل.pdf');
      ctx.notify('success', 'تم تصدير ملف PDF لجميع لوحات تصميم التعليم الشامل!');
    } catch {
      ctx.notify('error', 'تعذر تصدير ملف PDF حالياً.');
    } finally {
      setExportingPdf(false);
    }
  };

  const renderPosterHeader = (num: number, title: string, subtitle: string) => (
    <div className="border-b-2 border-[#0A192F] pb-3 mb-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {branding.logoDataUrl ? (
          <img
            src={branding.logoDataUrl}
            alt="شعار المعلم"
            className="w-11 h-11 rounded-lg border border-[#C89B3C] object-contain p-1 bg-white shrink-0"
          />
        ) : (
          <div className="w-11 h-11 rounded-lg bg-[#0A192F] text-[#D4AF37] font-extrabold text-sm flex items-center justify-center shrink-0">
            0{num}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#9A721C]">
            {INCLUSIVE_DESIGN_COURSE_NAME} · لوحة {num} من {IID_POSTER_META.length}
          </p>
          <h3 style={PRINT_HEADING_STYLE} className="text-base sm:text-lg font-extrabold text-[#0A192F] leading-snug">
            {title}
          </h3>
          <p className="text-[11px] text-slate-600">{subtitle}</p>
        </div>
      </div>
      <div className="text-left shrink-0 text-[10px] leading-relaxed text-slate-600 border-r border-slate-200 pr-3">
        <p className="font-extrabold text-[#0A192F]">{branding.teacherName}</p>
        <p>{branding.roleTitle}</p>
        <p dir="ltr" className="font-mono font-bold text-[#8A661B]">{branding.phones}</p>
      </div>
    </div>
  );

  const renderPosterFooter = () => (
    <div className="mt-4 pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2 text-[10px] text-slate-500">
      <span className="font-bold text-[#0A192F]">{branding.footerTag}</span>
      <span>مسار 2 / 431 · الفصل الدراسي الأول · إعداد منسّق للطباعة</span>
    </div>
  );

  const renderPosterCard = (meta: (typeof IID_POSTER_META)[number], children: React.ReactNode) => (
    <div key={meta.id} className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1 no-print">
        <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
          لوحة {meta.num}: {meta.title}
        </p>
        <button
          type="button"
          disabled={exportingPosterId === meta.id}
          onClick={() => void handleDownloadPosterPng(meta.id, meta.file)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] bg-white dark:bg-[#0D1B30] px-3 py-1.5 text-xs font-bold text-[#8A661B] dark:text-[#D4AF37] hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exportingPosterId === meta.id ? 'جاري التصدير...' : 'تحميل PNG'}</span>
        </button>
      </div>

      <div
        ref={(el) => {
          posterRefs.current[meta.id] = el;
        }}
        dir="rtl"
        style={PRINT_SHEET_STYLE}
        className="rounded-xl border border-slate-300 shadow-sm p-5 sm:p-6 text-slate-900"
      >
        {children}
      </div>
    </div>
  );

  if (activeTab === 'reference_pages') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {INCLUSIVE_DESIGN_BOOKLET_META.title}
              </h3>
              <p className="text-xs text-slate-500">
                {INCLUSIVE_DESIGN_BOOKLET_META.totalPhotos} صورة مرتبة من الغلاف (0) حتى ص 20 — بدون أي صفحة مفقودة
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث برقم الصفحة أو الموضوع..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'الكل (21)' },
              { id: 'cover', label: 'الغلاف' },
              { id: 'training', label: 'تدريب ص 1' },
              { id: 'summary', label: 'الشرح النظري (ص 2–5)' },
              { id: 'tf', label: 'صح وخطأ (ص 6–11)' },
              { id: 'mcq', label: 'اختر (ص 12–20)' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSectionFilter(item.id as typeof sectionFilter)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  sectionFilter === item.id
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPages.map((p) => {
            const rot = getRotation(p);
            return (
              <div
                key={p.pageNumber}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden flex flex-col"
              >
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-[#0A192F] text-[#D4AF37] px-2 py-0.5 text-[11px] font-extrabold ml-1.5">
                      {p.printedLabel}
                    </span>
                    <span className="text-[11px] font-bold text-[#8A661B] dark:text-[#D4AF37]">
                      {p.questionRange}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => rotatePage(p.pageNumber, p.defaultRotation, -1)}
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
                      title="تدوير يسار"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => rotatePage(p.pageNumber, p.defaultRotation, 1)}
                      className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
                      title="تدوير يمين"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setLightboxPageNo(p.pageNumber);
                  }}
                  className="bg-slate-100 dark:bg-slate-950 h-60 flex items-center justify-center overflow-hidden relative group"
                >
                  {brokenImages[p.pageNumber] ? (
                    <span className="text-xs text-slate-400">تعذر عرض الصورة</span>
                  ) : (
                    <img
                      src={p.imagePath}
                      alt={`${INCLUSIVE_DESIGN_COURSE_NAME} — ${p.printedLabel}`}
                      loading="lazy"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [p.pageNumber]: true }))}
                      style={{ transform: `rotate(${rot}deg)` }}
                      className="max-h-full max-w-full object-contain transition-transform duration-200"
                    />
                  )}
                </button>

                <div className="p-3 space-y-1 text-right">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                    {p.topicLabel}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{p.summaryNote}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Lightbox */}
        {lightboxPage && (
          <div
            dir="rtl"
            className="fixed inset-0 z-50 bg-black/85 flex flex-col p-4"
            onClick={() => setLightboxPageNo(null)}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 text-white mb-3 max-w-6xl w-full mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <p className="text-sm font-extrabold text-[#D4AF37]">
                  {lightboxPage.printedLabel} — {lightboxPage.topicLabel}
                </p>
                <p className="text-xs text-slate-300">{lightboxPage.questionRange}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLightboxZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
                  className="rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1"
                >
                  {lightboxZoom >= 2 ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                  <span>{lightboxZoom}x</span>
                </button>
                <button
                  type="button"
                  onClick={() => rotatePage(lightboxPage.pageNumber, lightboxPage.defaultRotation, 1)}
                  className="rounded-lg bg-white/15 p-1.5"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPageNo(null)}
                  className="rounded-lg bg-rose-600/80 p-1.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className="flex-1 flex items-center justify-center overflow-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={lightboxPage.imagePath}
                alt={lightboxPage.printedLabel}
                style={{
                  transform: `rotate(${getRotation(lightboxPage)}deg) scale(${lightboxZoom})`,
                }}
                className="max-h-[80vh] max-w-full object-contain transition-transform duration-200"
              />
            </div>

            <div
              className="flex items-center justify-center gap-4 mt-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={lightboxPage.pageNumber <= 0}
                onClick={() => setLightboxPageNo((p) => (p === null ? null : Math.max(0, p - 1)))}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-4 py-2 text-xs font-bold disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
                <span>الصفحة السابقة</span>
              </button>
              <span className="text-xs font-mono">
                {lightboxPage.pageNumber} / {INCLUSIVE_DESIGN_BOOKLET_PAGES.length - 1}
              </span>
              <button
                type="button"
                disabled={lightboxPage.pageNumber >= INCLUSIVE_DESIGN_BOOKLET_PAGES.length - 1}
                onClick={() =>
                  setLightboxPageNo((p) =>
                    p === null ? null : Math.min(INCLUSIVE_DESIGN_BOOKLET_PAGES.length - 1, p + 1)
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-4 py-2 text-xs font-bold disabled:opacity-35"
              >
                <span>الصفحة التالية</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C89B3C]/50 bg-[#0A192F] text-white px-4 py-3 no-print">
        <div>
          <p className="text-xs sm:text-sm font-extrabold text-[#D4AF37]">
            6 لوحات إنفوجرافيك بتصميم كمبيوتر وطباعة وورد واضحة — {INCLUSIVE_DESIGN_COURSE_NAME}
          </p>
          <p className="text-[11px] text-slate-300">
            خالية من أي خط يد أو تسطير — جاهزة للتحميل كصور PNG أو ملف PDF واحد للطباعة والمذاكرة
          </p>
        </div>
        <button
          type="button"
          disabled={exportingPdf}
          onClick={() => void handleExportAllPdf()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-extrabold hover:opacity-95 disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          <span>{exportingPdf ? 'جاري تجهيز PDF...' : 'تصدير جميع اللوحات PDF'}</span>
        </button>
      </div>

      {/* Poster 1: Core Concepts + Learning Curve SVG */}
      {renderPosterCard(
        IID_POSTER_META[0],
        <>
          {renderPosterHeader(1, 'المفاهيم الأساسية الأربعة ومنحنى التعلّم', 'الأساسيات المستخرجة من ص 2 وص 6–13')}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            {IID_CORE_CONCEPTS.map((c) => (
              <div key={c.title} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs sm:text-sm font-extrabold text-[#0A192F]">{c.title}</p>
                  <span className="rounded bg-[#0A192F] text-[#D4AF37] px-2 py-0.5 text-[10px] font-bold">
                    {c.badge}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-700">{c.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-[#C89B3C]/60 bg-amber-50/40 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="space-y-2 text-[11px] leading-relaxed text-slate-800">
              <p className="text-xs font-extrabold text-[#0A192F]">أنواع منحنيات التعلّم (أسئلة ص 7، 9، 12، 13، 18):</p>
              <p><strong className="text-emerald-800">• المنحنى الطردي:</strong> قياس التغير في الأداء من خلال <strong>زيادة كم المعلومات أو التحصيل</strong>.</p>
              <p><strong className="text-sky-800">• المنحنى العكسي:</strong> قياس التغير من خلال <strong>نقص الزمن أو الأخطاء</strong> بزيادة المحاولات.</p>
              <p><strong className="text-indigo-800">• منحنى النجاح:</strong> تسجيل <strong>الاستجابة الصحيحة</strong> عند تعلم مهارة حركية.</p>
              <p><strong className="text-amber-800">• المنحنى السلبي:</strong> تحسن واضح وسريع في المراحل الأولى (سهولة الموقف / قدرات مرتفعة / خبرة سابقة).</p>
            </div>
            <svg viewBox="0 0 300 175" className="w-full max-w-[300px] mx-auto bg-white rounded-lg border border-slate-200 p-1">
              <line x1="42" y1="20" x2="42" y2="145" stroke="#0A192F" strokeWidth="2.5" />
              <line x1="42" y1="145" x2="280" y2="145" stroke="#0A192F" strokeWidth="2.5" />
              <path d="M45 135 Q110 120 165 75 T270 30" fill="none" stroke="#0F766E" strokeWidth="3" />
              <path d="M45 38 Q95 92 160 120 T270 138" fill="none" stroke="#C89B3C" strokeWidth="2.5" strokeDasharray="6 4" />
              <text x="160" y="166" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0A192F">المحور الأفقي: الممارسة (المتغير المستقل)</text>
              <text x="18" y="84" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0A192F" transform="rotate(-90 18 84)">التغير في الأداء (التابع)</text>
              <text x="225" y="28" fontSize="10" fontWeight="700" fill="#0F766E">منحنى طردي ↑</text>
              <text x="210" y="132" fontSize="10" fontWeight="700" fill="#9A721C">منحنى عكسي ↓</text>
            </svg>
          </div>
          {renderPosterFooter()}
        </>
      )}

      {/* Poster 2: 4 Practice Types */}
      {renderPosterCard(
        IID_POSTER_META[1],
        <>
          {renderPosterHeader(2, 'أنواع الممارسة الأربعة وتأثيرها على التعلّم', 'مقارنة سريعة من ص 2 وص 7–10 وص 14 وص 18')}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {IID_PRACTICE_TYPES.map((pt) => {
              const border =
                pt.tone === 'rose'
                  ? 'border-rose-300 bg-rose-50/50'
                  : pt.tone === 'emerald'
                  ? 'border-emerald-300 bg-emerald-50/50'
                  : pt.tone === 'sky'
                  ? 'border-sky-300 bg-sky-50/50'
                  : 'border-amber-300 bg-amber-50/50';
              return (
                <div key={pt.type} className={`rounded-xl border-2 ${border} p-4 space-y-2`}>
                  <h4 className="text-sm font-extrabold text-[#0A192F]">{pt.type}</h4>
                  <p className="text-xs text-slate-700 leading-relaxed">{pt.desc}</p>
                  <p className="text-[11px] font-extrabold text-[#0A192F] bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
                    النتيجة: {pt.result}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 leading-relaxed">
            <strong>مقاييس قياس التعلّم (ص 6–12):</strong> الزمن · درجات الخطأ · عدد المحاولات (درجات الجهد) · زيادة كم المعلومات والتحصيل.
            <br />
            <strong>شروط التعلّم الثلاثة:</strong> الدافع + النضج + الممارسة (الممارسة وحدها لا تكفي بدون النضج والدافعية).
          </div>
          {renderPosterFooter()}
        </>
      )}

      {/* Poster 3: Maslow Pyramid + Drive vs Incentive */}
      {renderPosterCard(
        IID_POSTER_META[2],
        <>
          {renderPosterHeader(3, 'هرم ماسلو للدوافع والعلاقة بين الحافز والباعث', 'خلاصة الدوافع الأولية والثانوية من ص 2 وص 6–13')}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="space-y-2">
              {IID_MASLOW_AND_MOTIVES.map((m, idx) => (
                <div
                  key={m.level}
                  style={{ marginInline: `${(IID_MASLOW_AND_MOTIVES.length - 1 - idx) * 6}px` }}
                  className={`rounded-lg border px-3 py-2 text-center ${
                    idx === 0
                      ? 'bg-[#0A192F] text-[#F5DC8B] border-[#C89B3C]'
                      : idx === IID_MASLOW_AND_MOTIVES.length - 1
                      ? 'bg-amber-50 text-[#0A192F] border-[#C89B3C]'
                      : 'bg-slate-50 text-slate-900 border-slate-300'
                  }`}
                >
                  <p className="text-xs font-extrabold">{m.level}</p>
                  <p className={`text-[10px] mt-0.5 ${idx === 0 ? 'text-slate-200' : 'text-slate-600'}`}>{m.note}</p>
                </div>
              ))}
            </div>
            <div className="space-y-3 text-xs leading-relaxed">
              <div className="rounded-lg border border-slate-300 bg-white p-3.5 space-y-1.5">
                <p className="font-extrabold text-[#0A192F]">مكونات الدافع = الحافز + الباعث</p>
                <p><strong>• الحافز (داخلي / ذاتي):</strong> مثيرات داخلية يشعر بها الكائن الحي وتوجه استجاباته.</p>
                <p><strong>• الباعث (خارجي / موضوعي):</strong> الأشياء والموضوعات في البيئة الخارجية التي يهدف إليها الكائن الحي.</p>
                <p className="rounded bg-amber-50 border border-[#C89B3C]/60 px-2.5 py-1.5 font-extrabold text-[#8A661B]">
                  قاعدة امتحان مؤكدة: العلاقة بين الحافز والباعث «علاقة عكسية» وليست طردية!
                </p>
              </div>
              <div className="rounded-lg border border-slate-300 bg-slate-50 p-3.5 space-y-1">
                <p className="font-extrabold text-[#0A192F]">التصنيف الثلاثي للدوافع (ص 14 س 26):</p>
                <p>بيولوجية · انفعالية (أكثر مرونة وتنوعاً) · القيم والميول.</p>
                <p className="text-rose-700 font-bold">✕ «الدوافع النفسية» ليست من التصنيف الثلاثي.</p>
              </div>
            </div>
          </div>
          {renderPosterFooter()}
        </>
      )}

      {/* Poster 4: Comparison of 5 Learning Theories */}
      {renderPosterCard(
        IID_POSTER_META[3],
        <>
          {renderPosterHeader(4, 'مقارنة شاملة للنظريات الخمس (السلوكية والمعرفية)', 'ملخص ص 3–5 وأسئلة ص 7–20 في جدول واحد واضح')}
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-right border-collapse border border-slate-300">
              <thead>
                <tr className="bg-[#0A192F] text-[#F5DC8B]">
                  <th className="p-2 border border-slate-400 font-extrabold">النظرية</th>
                  <th className="p-2 border border-slate-400 font-extrabold">المدرسة / العالم</th>
                  <th className="p-2 border border-slate-400 font-extrabold">أهم القوانين والمبادئ</th>
                  <th className="p-2 border border-slate-400 font-extrabold">التطبيقات التربوية</th>
                </tr>
              </thead>
              <tbody>
                {IID_THEORIES_COMPARISON.map((t, i) => (
                  <tr key={t.theory} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="p-2 border border-slate-300 font-extrabold text-[#0A192F]">{t.theory}</td>
                    <td className="p-2 border border-slate-300 font-bold text-[#8A661B]">
                      {t.owner}
                      <span className="block text-[10px] text-slate-600 font-normal">{t.school}</span>
                    </td>
                    <td className="p-2 border border-slate-300 leading-relaxed">{t.laws}</td>
                    <td className="p-2 border border-slate-300 leading-relaxed">{t.keyApps}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderPosterFooter()}
        </>
      )}

      {/* Poster 5: Pairing Conditions + Recall + Reinforcement Schedules */}
      {renderPosterCard(
        IID_POSTER_META[4],
        <>
          {renderPosterHeader(5, 'شروط التعلّم بالاقتران والاسترجاع وجداول التعزيز', 'خلاصة ص 3 وص 8 وص 18–19')}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[11px] leading-relaxed">
            <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-2">
              <h4 className="text-xs font-extrabold text-[#0A192F] border-b border-slate-200 pb-1.5">
                شروط التعلّم بالاقتران (ص 3)
              </h4>
              <p>1. عدم وجود مشتتات للانتباه للكائن الحي.</p>
              <p>2. الاقتران لعدة مرات بين المثير الشرطي وغير الشرطي.</p>
              <p>3. وجود دافع لدى الكائن الحي الخاضع للتعلم الشرطي.</p>
              <p>4. الاقتران الزمني لا يتعدى <strong>3 ثوانٍ</strong> (وأفضل فترة = <strong>نصف ثانية</strong>).</p>
              <p className="rounded bg-white border border-slate-200 px-2.5 py-1.5 font-bold text-[#8A661B]">
                الترتيب الصحيح في الكلاسيكي: الاكتساب ← التعميم ← التمييز (ص 17 س 53).
              </p>
            </div>

            <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-2">
              <h4 className="text-xs font-extrabold text-[#0A192F] border-b border-slate-200 pb-1.5">
                الاسترجاع والاستدعاء وجداول التعزيز (ص 3 و18–19)
              </h4>
              <p><strong>• الاسترجاع التلقائي:</strong> دون وجود مثير ظاهر أو ملحوظ.</p>
              <p><strong>• الاسترجاع الاستجابي:</strong> بتأثير مؤثر مثل عرض سؤال أو صورة.</p>
              <p><strong>• مراحل الاسترجاع:</strong> البحث ← جمع المعلومات ← القياس والتقويم.</p>
              <p><strong>• النسبة الثابتة:</strong> مكافأة بعد عدد ثابت من الإجابات (مثلاً 5 تمارين).</p>
              <p><strong>• الفترة الزمنية الثابتة:</strong> تعزيز كل زمن ثابت (مثلاً كل 5 دقائق).</p>
            </div>
          </div>
          <div className="mt-3.5 rounded-lg border border-emerald-300 bg-emerald-50/50 p-3 text-xs text-slate-800">
            <strong>الفرق الذهبي في قانون الاستعداد (ثورنديك):</strong> يعتمد على عاملي <strong>النضج والخبرة</strong> ويمثل <strong>الأساس الفسيولوجي لقانون الأثر</strong> (س 37 و44 اختر).
          </div>
          {renderPosterFooter()}
        </>
      )}

      {/* Poster 6: Exam Traps */}
      {renderPosterCard(
        IID_POSTER_META[5],
        <>
          {renderPosterHeader(6, 'ورقة القواعد الحاسمة وفخاخ الامتحان', 'أكثر الأسئلة تكراراً ودقة من ص 1 + ص 6–20')}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {IID_EXAM_TRAPS.map((tr) => (
              <div key={tr.badge} className="rounded-xl border border-amber-300 bg-amber-50/40 p-3.5 space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-[#0A192F] text-[#D4AF37] px-2 py-0.5 text-[10px] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  {tr.badge}
                </span>
                <p className="text-xs font-extrabold text-[#0A192F]">{tr.title}</p>
                <p className="text-[11px] font-extrabold text-emerald-800 bg-white border border-emerald-200 rounded px-2 py-1">
                  {tr.answer}
                </p>
                <p className="text-[10px] text-slate-600">{tr.note}</p>
              </div>
            ))}
          </div>
          {renderPosterFooter()}
        </>
      )}
    </div>
  );
};
