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
  ACTION_RESEARCH_CURR_BOOKLET_META,
  ACTION_RESEARCH_CURR_BOOKLET_PAGES,
  ARC_CORRECTIONS_LOG,
  ARC_ESSAY_SUMMARIES,
  ARC_PROBLEM_TYPES,
  ARC_TRIANGULATION_TYPES,
  type ActionResearchCurrBookletPageEntry,
} from '../../data/actionResearchCurrBookletPages';
import { ACTION_RESEARCH_CURR_COURSE_NAME } from '../../data/actionResearchCurrQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface ActionResearchCurrBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface ActionResearchCurrInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: ActionResearchCurrBranding;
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

const ARC_POSTER_META = [
  { id: 'arc_poster_1', num: 1, title: 'المفهوم والأسس وأنواع المشكلات والتثليث', file: '01-المفهوم-والأسس-والمشكلات' },
  { id: 'arc_poster_2', num: 2, title: 'الفوائد العشرة والأنواع الأربعة وصياغة السؤال الجيد', file: '02-الفوائد-والأنواع-والاستبانة' },
  { id: 'arc_poster_3', num: 3, title: 'سجل المراجعات والتصحيحات المعتمدة على المذكرة', file: '03-سجل-المراجعات-والتصحيحات' },
];

export const ActionResearchCurrInfographicContent: React.FC<ActionResearchCurrInfographicContentProps> = ({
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
    return ACTION_RESEARCH_CURR_BOOKLET_PAGES.filter((p) => {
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

  const lightboxPage: ActionResearchCurrBookletPageEntry | null = useMemo(
    () =>
      lightboxIndex === null
        ? null
        : ACTION_RESEARCH_CURR_BOOKLET_PAGES[lightboxIndex] || null,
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
            : Math.min(ACTION_RESEARCH_CURR_BOOKLET_PAGES.length - 1, prev + 1)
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

      for (const meta of ARC_POSTER_META) {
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
        pdf.save('البحث-الإجرائي-قسم-المناهج-إنفوجرافيك.pdf');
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
          <div className="text-[11px] font-bold" style={{ color: '#0F766E' }}>
            {ACTION_RESEARCH_CURR_COURSE_NAME} · الدبلوم العام في التربية (مسار 2 / 431)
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
      <span style={{ color: '#0A192F' }}>لوحة {num} من {ARC_POSTER_META.length}</span>
    </div>
  );

  if (activeTab === 'reference_pages') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                صور المذكرة الأصلية المرتّبة ({ACTION_RESEARCH_CURR_BOOKLET_META.totalPhotos} صورة)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {ACTION_RESEARCH_CURR_BOOKLET_META.title} — الغلاف (0) ثم الصفحات (2 ← 13)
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
                ['all', `الكل (${ACTION_RESEARCH_CURR_BOOKLET_PAGES.length})`],
                ['cover', 'الغلاف (1)'],
                ['tf', 'صواب وخطأ (7)'],
                ['mcq', 'اختيار من متعدد (2)'],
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
            const globalIdx = ACTION_RESEARCH_CURR_BOOKLET_PAGES.findIndex(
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
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#0F766E] dark:text-teal-400">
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
                {lightboxIndex + 1} / {ACTION_RESEARCH_CURR_BOOKLET_PAGES.length}
              </span>
              <button
                type="button"
                disabled={lightboxIndex >= ACTION_RESEARCH_CURR_BOOKLET_PAGES.length - 1}
                onClick={() =>
                  setLightboxIndex((i) =>
                    i === null
                      ? null
                      : Math.min(ACTION_RESEARCH_CURR_BOOKLET_PAGES.length - 1, i + 1)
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 no-print">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            لوحات إنفوجرافيك كمبيوتر — {ACTION_RESEARCH_CURR_COURSE_NAME}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            3 لوحات شاملة بخط Cairo الرسمي جاهزة للحفظ كـ PNG أو PDF للطباعة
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

      {/* Poster 1 */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(ARC_POSTER_META[0].id, ARC_POSTER_META[0].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 1 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[ARC_POSTER_META[0].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            1,
            ARC_POSTER_META[0].title,
            'تعريف البحث الإجرائي، أسسه الستة، تصنيف المشكلات الأربع، وأنواع التثليث'
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="rounded-xl border border-slate-200 p-4" style={{ backgroundColor: '#F8FAFC' }}>
              <h4 className="text-sm font-black mb-2" style={{ color: '#0A192F' }}>
                س 1 ({ARC_ESSAY_SUMMARIES[0].pageLabel}): {ARC_ESSAY_SUMMARIES[0].question}
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-800 list-disc pr-4">
                {ARC_ESSAY_SUMMARIES[0].points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 p-4" style={{ backgroundColor: '#F0FDFA' }}>
              <h4 className="text-sm font-black mb-2" style={{ color: '#0F766E' }}>
                س 2 ({ARC_ESSAY_SUMMARIES[1].pageLabel}): {ARC_ESSAY_SUMMARIES[1].question}
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-800">
                {ARC_ESSAY_SUMMARIES[1].points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>
          </div>

          <h4 className="text-sm font-black mb-2" style={{ color: '#0A192F' }}>
            تصنيف المشكلات التي يعالجها البحث الإجرائي (ص 5–6)
          </h4>
          <table className="w-full text-xs border-collapse mb-4">
            <thead>
              <tr style={{ backgroundColor: '#0A192F', color: '#D4AF37' }}>
                <th className="border border-slate-300 px-3 py-2 text-right w-28">نوع المشكلة</th>
                <th className="border border-slate-300 px-3 py-2 text-right w-48">المجال الأساسي</th>
                <th className="border border-slate-300 px-3 py-2 text-right">أبرز الأمثلة الواردة بالمذكرة</th>
              </tr>
            </thead>
            <tbody>
              {ARC_PROBLEM_TYPES.map((row, idx) => (
                <tr key={row.type} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                  <td className="border border-slate-300 px-3 py-2 font-black" style={{ color: '#0F766E' }}>
                    {row.type}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 font-bold text-slate-800">
                    {row.scope}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-slate-700">{row.examples}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h4 className="text-sm font-black mb-2" style={{ color: '#0A192F' }}>
            مفهوم التثليث وأنواعه الثلاثة (ص 7 و ص 10)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ARC_TRIANGULATION_TYPES.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#C89B3C]/50 p-3"
                style={{ backgroundColor: '#FFFBEB' }}
              >
                <div className="text-xs font-black mb-1" style={{ color: '#92400E' }}>
                  {item.name}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-800">{item.definition}</p>
              </div>
            ))}
          </div>

          {renderPosterFooter(1)}
        </div>
      </div>

      {/* Poster 2 */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(ARC_POSTER_META[1].id, ARC_POSTER_META[1].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 2 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[ARC_POSTER_META[1].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            2,
            ARC_POSTER_META[1].title,
            'ملخص الأسئلة المقالية الثالث والرابع والخامس (ص 12–13)'
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="rounded-xl border border-slate-200 p-4" style={{ backgroundColor: '#F8FAFC' }}>
              <h4 className="text-sm font-black mb-2" style={{ color: '#0A192F' }}>
                س 3 ({ARC_ESSAY_SUMMARIES[2].pageLabel}): {ARC_ESSAY_SUMMARIES[2].question}
              </h4>
              <ul className="space-y-1 text-xs leading-relaxed text-slate-800">
                {ARC_ESSAY_SUMMARIES[2].points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 p-4" style={{ backgroundColor: '#F0FDFA' }}>
                <h4 className="text-sm font-black mb-2" style={{ color: '#0F766E' }}>
                  س 4 ({ARC_ESSAY_SUMMARIES[3].pageLabel}): {ARC_ESSAY_SUMMARIES[3].question}
                </h4>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-800">
                  {ARC_ESSAY_SUMMARIES[3].points.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
                {ARC_ESSAY_SUMMARIES[3].note && (
                  <p className="mt-2 text-[11px] font-bold text-amber-800">
                    * {ARC_ESSAY_SUMMARIES[3].note}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4" style={{ backgroundColor: '#FFFBEB' }}>
                <h4 className="text-sm font-black mb-2" style={{ color: '#92400E' }}>
                  س 5 ({ARC_ESSAY_SUMMARIES[4].pageLabel}): {ARC_ESSAY_SUMMARIES[4].question}
                </h4>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-800">
                  {ARC_ESSAY_SUMMARIES[4].points.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {renderPosterFooter(2)}
        </div>
      </div>

      {/* Poster 3 */}
      <div className="space-y-2">
        <div className="flex justify-end no-print">
          <button
            type="button"
            disabled={exportingPosterId !== null}
            onClick={() => void handleDownloadPoster(ARC_POSTER_META[2].id, ARC_POSTER_META[2].file)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل لوحة 3 (PNG)</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[ARC_POSTER_META[2].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          dir="rtl"
          className="rounded-2xl border-2 border-[#0A192F]/20 p-6 text-slate-900 shadow-sm"
        >
          {renderPosterHeader(
            3,
            ARC_POSTER_META[2].title,
            'توثيق كامل لكل التصحيحات المطبعية وتنبيهات المراجعة على مذكرة البحث الإجرائي (قسم المناهج)'
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div className="rounded-xl p-3 text-center border border-slate-200" style={{ backgroundColor: '#F8FAFC' }}>
              <div className="text-2xl font-black" style={{ color: '#0A192F' }}>
                {ACTION_RESEARCH_CURR_BOOKLET_META.tfCount}
              </div>
              <div className="text-xs font-bold text-slate-600">سؤال صواب وخطأ (ص 2–8)</div>
            </div>
            <div className="rounded-xl p-3 text-center border border-slate-200" style={{ backgroundColor: '#F0FDFA' }}>
              <div className="text-2xl font-black" style={{ color: '#0F766E' }}>
                {ACTION_RESEARCH_CURR_BOOKLET_META.mcqCount}
              </div>
              <div className="text-xs font-bold text-slate-600">سؤال اختيار من متعدد (ص 9–11)</div>
            </div>
            <div className="rounded-xl p-3 text-center border border-slate-200" style={{ backgroundColor: '#FFFBEB' }}>
              <div className="text-2xl font-black" style={{ color: '#92400E' }}>
                {ACTION_RESEARCH_CURR_BOOKLET_META.essayCount}
              </div>
              <div className="text-xs font-bold text-slate-600">أسئلة مقالية نموذجية (ص 11–13)</div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-300 p-4" style={{ backgroundColor: '#FFFBEB' }}>
            <h4 className="text-sm font-black mb-2.5" style={{ color: '#92400E' }}>
              التعديلات والملاحظات الموثّقة بدقة على النسخة المطبوعة
            </h4>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-900 list-decimal pr-5">
              {ARC_CORRECTIONS_LOG.map((note, idx) => (
                <li key={idx} className="font-semibold">
                  {note}
                </li>
              ))}
            </ol>
          </div>

          {renderPosterFooter(3)}
        </div>
      </div>
    </div>
  );
};
