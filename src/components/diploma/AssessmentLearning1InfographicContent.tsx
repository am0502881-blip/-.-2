import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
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
  ASSESSMENT_CORRECTIONS_LOG,
  ASSESSMENT_ESSAY_MODELS,
  ASSESSMENT_KEY_FORMULAS,
  ASSESSMENT_LEARNING_1_BOOKLET_META,
  ASSESSMENT_LEARNING_1_BOOKLET_PAGES,
  ASSESSMENT_SCALES_TABLE,
  type AssessmentLearning1BookletPageEntry,
} from '../../data/assessmentLearning1BookletPages';
import { ASSESSMENT_LEARNING_1_COURSE_NAME } from '../../data/assessmentLearning1Questions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface AssessmentLearning1Branding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface AssessmentLearning1InfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: AssessmentLearning1Branding;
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

const AL1_POSTER_META = [
  { id: 'al1_poster_1', num: 1, title: 'رتب القياس الأربع والقوانين الحسابية الأساسية', file: '01-رتب-القياس-والقوانين' },
  { id: 'al1_poster_2', num: 2, title: 'الأسئلة المقالية ومفاتيح إجاباتها (س 1 ← س 12)', file: '02-المقالي-س1-الى-س12' },
  { id: 'al1_poster_3', num: 3, title: 'الأسئلة المقالية ومفاتيح إجاباتها (س 13 ← س 24)', file: '03-المقالي-س13-الى-س24' },
  { id: 'al1_poster_4', num: 4, title: 'ملخص المذكرة وسجل التحقق والتصحيحات', file: '04-ملخص-وسجل-التصحيحات' },
];

export const AssessmentLearning1InfographicContent: React.FC<AssessmentLearning1InfographicContentProps> = ({
  ctx,
  branding,
  activeTab,
}) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'cover' | 'tf' | 'mcq' | 'essay'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ASSESSMENT_LEARNING_1_BOOKLET_PAGES.filter((p) => {
      if (sectionFilter !== 'all' && p.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        p.printedLabel.toLowerCase().includes(q) ||
        p.topicLabel.toLowerCase().includes(q) ||
        p.summaryNote.toLowerCase().includes(q) ||
        p.questionRange.toLowerCase().includes(q)
      );
    });
  }, [sectionFilter, searchQuery]);

  const lightboxPage: AssessmentLearning1BookletPageEntry | null = useMemo(
    () =>
      lightboxIndex === null
        ? null
        : ASSESSMENT_LEARNING_1_BOOKLET_PAGES[lightboxIndex] || null,
    [lightboxIndex]
  );

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : Math.min(ASSESSMENT_LEARNING_1_BOOKLET_PAGES.length - 1, prev + 1)
        );
      }
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex]);

  const handleDownloadPoster = async (posterId: string, fileName: string) => {
    const el = posterRefs.current[posterId];
    if (!el || exportingPosterId) return;
    setExportingPosterId(posterId);
    try {
      const dataUrl = await toPng(el, { pixelRatio: 2, backgroundColor: '#FFFFFF', cacheBust: true });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${fileName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      ctx.notify('success', `تم تحميل اللوحة: ${fileName}.png`);
    } catch {
      ctx.notify('error', 'تعذر تصدير اللوحة كصورة.');
    } finally {
      setExportingPosterId(null);
    }
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      let added = 0;

      for (const meta of AL1_POSTER_META) {
        const el = posterRefs.current[meta.id];
        if (!el) continue;
        const dataUrl = await toPng(el, { pixelRatio: 2, backgroundColor: '#FFFFFF', cacheBust: true });
        if (added > 0) pdf.addPage();
        const imgProps = pdf.getImageProperties(dataUrl);
        const ratio = Math.min((pageW - 10) / imgProps.width, (pageH - 10) / imgProps.height);
        const drawW = imgProps.width * ratio;
        const drawH = imgProps.height * ratio;
        pdf.addImage(dataUrl, 'PNG', (pageW - drawW) / 2, (pageH - drawH) / 2, drawW, drawH);
        added += 1;
      }

      if (added > 0) {
        pdf.save('تقويم-التعليم-والتعلم-1-إنفوجرافيك.pdf');
        ctx.notify('success', 'تم تصدير جميع اللوحات في ملف PDF جاهز للطباعة.');
      }
    } catch {
      ctx.notify('error', 'تعذر إنشاء ملف PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const renderPosterHeader = (num: number, title: string, subtitle: string) => (
    <div
      className="flex items-center justify-between gap-4 border-b-4 pb-3 mb-4"
      style={{ borderColor: '#C89B3C' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {branding.logoDataUrl ? (
          <img
            src={branding.logoDataUrl}
            alt="logo"
            className="w-12 h-12 rounded-xl object-cover border-2 shrink-0"
            style={{ borderColor: '#0A192F' }}
          />
        ) : (
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-lg text-white shrink-0"
            style={{ backgroundColor: '#0A192F' }}
          >
            {num}
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[11px] font-bold" style={{ color: '#1D4ED8' }}>
            {ASSESSMENT_LEARNING_1_COURSE_NAME} · الدبلوم العام في التربية (مسار 2 / 431)
          </div>
          <h3 className="text-lg font-black leading-snug" style={{ color: '#0A192F' }}>
            لوحة {num}: {title}
          </h3>
          <p className="text-[11px] font-semibold" style={{ color: '#475569' }}>
            {subtitle}
          </p>
        </div>
      </div>
      <div className="text-left shrink-0">
        <div className="text-xs font-black" style={{ color: '#0A192F' }}>
          {branding.teacherName}
        </div>
        <div className="text-[10px] font-semibold" style={{ color: '#64748B' }}>
          {branding.roleTitle}
        </div>
      </div>
    </div>
  );

  const renderPosterFooter = (num: number) => (
    <div
      className="mt-4 pt-2 border-t flex items-center justify-between text-[10px] font-bold"
      style={{ borderColor: '#CBD5E1', color: '#475569' }}
    >
      <span>{branding.footerTag}</span>
      <span dir="ltr">{branding.phones}</span>
      <span style={{ color: '#0A192F' }}>لوحة {num} من {AL1_POSTER_META.length}</span>
    </div>
  );

  if (activeTab === 'reference_pages') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                صور المذكرة الأصلية المرتّبة ({ASSESSMENT_LEARNING_1_BOOKLET_META.totalPhotos} صورة مكتملة)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {ASSESSMENT_LEARNING_1_BOOKLET_META.title} — الغلاف (0) ثم الصفحات (1 ← 15)
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث برقم الصفحة أو الموضوع..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 pr-8 pl-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `الكل (${ASSESSMENT_LEARNING_1_BOOKLET_PAGES.length})`],
                ['cover', 'الغلاف (1)'],
                ['tf', 'صواب وخطأ (4)'],
                ['mcq', 'اختيار من متعدد (8)'],
                ['essay', 'مقالي (3)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSectionFilter(key)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  sectionFilter === key
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPages.map((page) => {
            const rot = pageRotations[page.pageNumber] ?? page.defaultRotation;
            const globalIdx = ASSESSMENT_LEARNING_1_BOOKLET_PAGES.findIndex(
              (x) => x.pageNumber === page.pageNumber
            );
            return (
              <div
                key={page.pageNumber}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setZoom(1);
                    setLightboxIndex(globalIdx);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setZoom(1);
                      setLightboxIndex(globalIdx);
                    }
                  }}
                  className="aspect-[3/4] bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center cursor-zoom-in relative"
                >
                  {brokenImages[page.pageNumber] ? (
                    <span className="text-xs text-slate-500 p-4 text-center">
                      تعذر تحميل الصورة ({page.printedLabel})
                    </span>
                  ) : (
                    <img
                      src={page.imagePath}
                      alt={page.topicLabel}
                      loading="lazy"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [page.pageNumber]: true }))
                      }
                      className="w-full h-full object-contain transition-transform duration-200"
                      style={{ transform: `rotate(${rot}deg)` }}
                    />
                  )}
                  <span className="absolute top-2 right-2 rounded-lg bg-[#0A192F]/90 text-[#D4AF37] px-2 py-0.5 text-[11px] font-bold">
                    {page.printedLabel}
                  </span>
                </div>
                <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#1D4ED8] dark:text-sky-400">
                      <span>{page.sectionLabel}</span>
                      <span className="text-slate-500 dark:text-slate-400">{page.questionRange}</span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {page.topicLabel}
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {page.summaryNote}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() =>
                        setPageRotations((prev) => ({
                          ...prev,
                          [page.pageNumber]: stepRotation(rot, -1),
                        }))
                      }
                      title="تدوير يسار"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPageRotations((prev) => ({
                          ...prev,
                          [page.pageNumber]: stepRotation(rot, 1),
                        }))
                      }
                      title="تدوير يمين"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {lightboxPage && lightboxIndex !== null && (
          <div className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-3 sm:p-6">
            <div className="w-full max-w-5xl flex items-center justify-between text-white mb-3 gap-2">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">
                  {lightboxPage.printedLabel} — {lightboxPage.topicLabel}
                </p>
                <p className="text-[11px] text-slate-300">{lightboxPage.questionRange}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="p-2 rounded-lg bg-rose-600 hover:bg-rose-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="relative flex-1 w-full max-w-5xl overflow-auto flex items-center justify-center rounded-2xl bg-slate-950/60">
              <img
                src={lightboxPage.imagePath}
                alt={lightboxPage.topicLabel}
                className="max-h-[75vh] object-contain transition-transform duration-150"
                style={{
                  transform: `scale(${zoom}) rotate(${
                    pageRotations[lightboxPage.pageNumber] ?? lightboxPage.defaultRotation
                  }deg)`,
                }}
              />
            </div>
            <div className="flex items-center justify-center gap-4 mt-3">
              <button
                type="button"
                disabled={lightboxIndex <= 0}
                onClick={() => setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)))}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-white px-4 py-2 text-xs font-bold"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابقة</span>
              </button>
              <span className="text-xs text-slate-300 font-bold tabular-nums">
                {lightboxIndex + 1} / {ASSESSMENT_LEARNING_1_BOOKLET_PAGES.length}
              </span>
              <button
                type="button"
                disabled={lightboxIndex >= ASSESSMENT_LEARNING_1_BOOKLET_PAGES.length - 1}
                onClick={() =>
                  setLightboxIndex((i) =>
                    i === null
                      ? null
                      : Math.min(ASSESSMENT_LEARNING_1_BOOKLET_PAGES.length - 1, i + 1)
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-white px-4 py-2 text-xs font-bold"
              >
                <span>التالية</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const essaysPart1 = ASSESSMENT_ESSAY_MODELS.slice(0, 12);
  const essaysPart2 = ASSESSMENT_ESSAY_MODELS.slice(12);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 no-print">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            لوحات إنفوجرافيك كمبيوتر — {ASSESSMENT_LEARNING_1_COURSE_NAME}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            4 لوحات شاملة بخط Cairo الرسمي (رتب القياس + القوانين + 24 مقالي + سجل التحقق) جاهزة للحفظ كـ PNG أو PDF
          </p>
        </div>
        <button
          type="button"
          disabled={exportingPdf}
          onClick={() => void handleExportPdf()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 text-xs font-bold hover:opacity-95 disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          <span>{exportingPdf ? 'جاري تجهيز PDF...' : 'تحميل كل اللوحات PDF'}</span>
        </button>
      </div>

      {/* Poster 1: Scales & Formulas */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(AL1_POSTER_META[0].id, AL1_POSTER_META[0].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 1 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[AL1_POSTER_META[0].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            1,
            AL1_POSTER_META[0].title,
            'مقارنة مستويات القياس الأربعة + القوانين الحسابية الأربعة بالأمثلة المحلولة'
          )}

          <h4 className="text-sm font-black mb-2" style={{ color: '#0A192F' }}>
            أولاً: مقارنة رتب (مستويات) القياس الأربعة
          </h4>
          <table className="w-full text-xs border-collapse mb-5">
            <thead>
              <tr style={{ backgroundColor: '#0A192F', color: '#D4AF37' }}>
                <th className="border border-slate-300 px-3 py-2 text-right w-28">المستوى</th>
                <th className="border border-slate-300 px-3 py-2 text-right">الخصائص الأساسية</th>
                <th className="border border-slate-300 px-3 py-2 text-right w-36">حالة الصفر</th>
                <th className="border border-slate-300 px-3 py-2 text-right w-52">أمثلة من المقرر</th>
              </tr>
            </thead>
            <tbody>
              {ASSESSMENT_SCALES_TABLE.map((row, idx) => (
                <tr key={row.level} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                  <td className="border border-slate-300 px-3 py-2 font-black" style={{ color: '#1D4ED8' }}>
                    {row.level}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-slate-800">{row.traits}</td>
                  <td className="border border-slate-300 px-3 py-2 font-bold text-slate-700">{row.zero}</td>
                  <td className="border border-slate-300 px-3 py-2 text-slate-700">{row.example}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h4 className="text-sm font-black mb-2" style={{ color: '#0A192F' }}>
            ثانياً: القوانين والمسائل الحسابية الأربعة في الامتحان
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ASSESSMENT_KEY_FORMULAS.map((f) => (
              <div
                key={f.title}
                className="rounded-xl border border-[#C89B3C]/60 p-3.5"
                style={{ backgroundColor: '#FFFBEB' }}
              >
                <div className="text-xs font-black mb-1" style={{ color: '#92400E' }}>
                  {f.title}
                </div>
                <div
                  className="text-xs font-black rounded-lg px-2.5 py-1.5 mb-1.5"
                  style={{ backgroundColor: '#FFFFFF', color: '#0A192F', border: '1px solid #FDE68A' }}
                >
                  {f.formula}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-800">{f.example}</p>
              </div>
            ))}
          </div>

          {renderPosterFooter(1)}
        </div>
      </div>

      {/* Poster 2: Essays 1–12 */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(AL1_POSTER_META[1].id, AL1_POSTER_META[1].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 2 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[AL1_POSTER_META[1].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            2,
            AL1_POSTER_META[1].title,
            'مفاتيح الإجابة النموذجية — ص 13 وص 14'
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {essaysPart1.map((item) => (
              <div
                key={item.number}
                className="rounded-xl border border-slate-200 p-3"
                style={{ backgroundColor: item.number % 2 === 1 ? '#F8FAFC' : '#FFFFFF' }}
              >
                <div className="text-xs font-black mb-1" style={{ color: '#0A192F' }}>
                  س {item.number} ({item.pageLabel}): {item.question}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-800">{item.answer}</p>
              </div>
            ))}
          </div>
          {renderPosterFooter(2)}
        </div>
      </div>

      {/* Poster 3: Essays 13–24 */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(AL1_POSTER_META[2].id, AL1_POSTER_META[2].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 3 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[AL1_POSTER_META[2].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            3,
            AL1_POSTER_META[2].title,
            'مفاتيح الإجابة النموذجية — ص 14 وص 15'
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {essaysPart2.map((item) => (
              <div
                key={item.number}
                className="rounded-xl border border-slate-200 p-3"
                style={{ backgroundColor: item.number % 2 === 1 ? '#F0F9FF' : '#FFFFFF' }}
              >
                <div className="text-xs font-black mb-1" style={{ color: '#0A192F' }}>
                  س {item.number} ({item.pageLabel}): {item.question}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-800">{item.answer}</p>
              </div>
            ))}
          </div>
          {renderPosterFooter(3)}
        </div>
      </div>

      {/* Poster 4: Summary & Verification Log */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(AL1_POSTER_META[3].id, AL1_POSTER_META[3].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 4 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[AL1_POSTER_META[3].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            4,
            AL1_POSTER_META[3].title,
            'توثيق كامل لكل عناصر مذكرة تقويم التعليم والتعلم 1 وتدقيقها'
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div className="rounded-xl p-3 text-center border border-slate-200" style={{ backgroundColor: '#F8FAFC' }}>
              <div className="text-2xl font-black" style={{ color: '#0A192F' }}>
                {ASSESSMENT_LEARNING_1_BOOKLET_META.tfCount}
              </div>
              <div className="text-xs font-bold text-slate-600">سؤال صواب وخطأ (ص 1–4)</div>
            </div>
            <div className="rounded-xl p-3 text-center border border-slate-200" style={{ backgroundColor: '#EFF6FF' }}>
              <div className="text-2xl font-black" style={{ color: '#1D4ED8' }}>
                {ASSESSMENT_LEARNING_1_BOOKLET_META.mcqCount}
              </div>
              <div className="text-xs font-bold text-slate-600">سؤال اختيار من متعدد (ص 4–13)</div>
            </div>
            <div className="rounded-xl p-3 text-center border border-slate-200" style={{ backgroundColor: '#FFFBEB' }}>
              <div className="text-2xl font-black" style={{ color: '#92400E' }}>
                {ASSESSMENT_LEARNING_1_BOOKLET_META.essayCount}
              </div>
              <div className="text-xs font-bold text-slate-600">سؤال مقالي نموذجي (ص 13–15)</div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-300 p-4" style={{ backgroundColor: '#FFFBEB' }}>
            <h4 className="text-sm font-black mb-2.5" style={{ color: '#92400E' }}>
              ملاحظات الفحص والتدقيق الموثّقة
            </h4>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-900 list-decimal pr-5">
              {ASSESSMENT_CORRECTIONS_LOG.map((note, idx) => (
                <li key={idx} className="font-semibold">
                  {note}
                </li>
              ))}
            </ol>
          </div>

          {renderPosterFooter(4)}
        </div>
      </div>
    </div>
  );
};
