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
  SKS_CHARACTERISTICS,
  SKS_CONCEPT_COMPARISON,
  SKS_CONTENT_ELEMENTS,
  SKS_ESSAY_MODELS,
  SKS_INTEGRATION_APPROACHES,
  SKS_ORGANIZATION_CRITERIA,
  SKS_SELECTION_FACTORS_AND_CRITERIA,
  SKS_SELECTION_STEPS,
  SUBJECT_KNOWLEDGE_BOOKLET_META,
  SUBJECT_KNOWLEDGE_BOOKLET_PAGES,
  type SubjectKnowledgeBookletPageEntry,
} from '../../data/subjectKnowledgeBookletPages';
import { SUBJECT_KNOWLEDGE_COURSE_NAME } from '../../data/subjectKnowledgeQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface SubjectKnowledgeBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface SubjectKnowledgeInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: SubjectKnowledgeBranding;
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

const SKS_POSTER_META = [
  { id: 'sks_poster_1', num: 1, title: 'المفهوم والفرق بين المنهج والمادة وعناصر المحتوى (م1)', file: '01-المفهوم-وعناصر-المحتوى' },
  { id: 'sks_poster_2', num: 2, title: 'خصائص معارف المادة ومهاراتها (القصدية، الشمول، الاستمرارية)', file: '02-خصائص-المادة-ومهاراتها' },
  { id: 'sks_poster_3', num: 3, title: 'العوامل المؤثرة ومعايير اختيار المحتوى (م3 + م4)', file: '03-العوامل-ومعايير-الاختيار' },
  { id: 'sks_poster_4', num: 4, title: 'إجراءات الاختيار ومبادئ ومداخل التنظيم والتكامل (م5 + م6)', file: '04-إجراءات-الاختيار-والتنظيم' },
  { id: 'sks_poster_5', num: 5, title: 'الإجابات النموذجية للأسئلة المقالية الأربعة (ص 13–14)', file: '05-الأسئلة-المقالية-النموذجية' },
];

export const SubjectKnowledgeInfographicContent: React.FC<SubjectKnowledgeInfographicContentProps> = ({
  ctx,
  branding,
  activeTab,
}) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'cover' | 'topics' | 'essay' | 'review'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SUBJECT_KNOWLEDGE_BOOKLET_PAGES.filter((p) => {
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

  const lightboxPage: SubjectKnowledgeBookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : SUBJECT_KNOWLEDGE_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      if (e.key === 'ArrowLeft') {
        setLightboxPageNo((prev) =>
          prev === null ? null : Math.min(SUBJECT_KNOWLEDGE_BOOKLET_PAGES.length - 1, prev + 1)
        );
      }
      if (e.key === 'ArrowRight') {
        setLightboxPageNo((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPageNo]);

  const handleDownloadPoster = async (posterId: string, fileName: string) => {
    const el = posterRefs.current[posterId];
    if (!el || exportingPosterId) return;
    setExportingPosterId(posterId);
    try {
      const dataUrl = await toPng(el, { pixelRatio: 2, backgroundColor: '#FFFFFF', cacheBust: true });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${fileName}.png`;
      a.click();
      ctx.notify('success', `تم تحميل لوحة «${fileName}» بجودة عالية.`);
    } catch {
      ctx.notify('error', 'تعذر تصدير اللوحة حالياً.');
    } finally {
      setExportingPosterId(null);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      let pdf: jsPDF | null = null;
      for (const meta of SKS_POSTER_META) {
        const el = posterRefs.current[meta.id];
        if (!el) continue;
        const dataUrl = await toPng(el, { pixelRatio: 2, backgroundColor: '#FFFFFF', cacheBust: true });
        const imgProps = { w: el.offsetWidth || 900, h: el.offsetHeight || 1100 };
        const pdfWidth = 210;
        const pdfHeight = Math.max(120, Math.round((imgProps.h / imgProps.w) * pdfWidth));
        if (!pdf) {
          pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: [pdfWidth, pdfHeight] });
        } else {
          pdf.addPage([pdfWidth, pdfHeight], 'p');
        }
        pdf.addImage(dataUrl, 'PNG', 0, 0, pdfWidth, pdfHeight);
      }
      if (pdf) {
        pdf.save('إنفوجرافيك-معارف-المادة-ومهاراتها-كامل.pdf');
        ctx.notify('success', 'تم تجهيز وتحميل ملف PDF الكامل لجميع اللوحات (5 لوحات).');
      }
    } catch {
      ctx.notify('error', 'تعذر إنشاء ملف PDF حالياً.');
    } finally {
      setExportingPdf(false);
    }
  };

  const renderPosterHeader = (num: number, title: string) => (
    <div className="bg-[#0A192F] text-white px-6 py-4 flex items-center justify-between gap-4 border-b-4 border-[#C89B3C]">
      <div className="flex items-center gap-3 min-w-0">
        {branding.logoDataUrl && (
          <img
            src={branding.logoDataUrl}
            alt={branding.teacherName}
            className="w-12 h-12 rounded-xl object-cover border border-[#D4AF37]/60 shrink-0"
          />
        )}
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#F5DC8B]">
            {SUBJECT_KNOWLEDGE_COURSE_NAME} — مسار 2 / 431 · الدبلوم العام في التربية
          </p>
          <h3 className="text-lg font-extrabold leading-snug text-white">{title}</h3>
        </div>
      </div>
      <div className="text-left shrink-0">
        <span className="inline-block rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1 text-xs font-extrabold">
          لوحة {num} / 5
        </span>
      </div>
    </div>
  );

  const renderPosterFooter = () => (
    <div className="bg-slate-50 border-t border-slate-200 px-6 py-2.5 flex items-center justify-between text-[11px] font-bold text-slate-600">
      <span>{branding.teacherName} — {branding.roleTitle}</span>
      <span>{branding.phones || branding.footerTag}</span>
    </div>
  );

  if (activeTab === 'reference_pages') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {SUBJECT_KNOWLEDGE_BOOKLET_META.title} — المذكرة الأصلية المصوّرة ({SUBJECT_KNOWLEDGE_BOOKLET_PAGES.length} صورة)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {SUBJECT_KNOWLEDGE_BOOKLET_META.sourceNote}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `الكل (${SUBJECT_KNOWLEDGE_BOOKLET_PAGES.length})`],
                  ['cover', 'الغلاف (1)'],
                  ['topics', 'الموضوعات (12)'],
                  ['essay', 'مقالي (2)'],
                  ['review', 'اختبر نفسك (1)'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSectionFilter(k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    sectionFilter === k
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم الصفحة أو الموضوع..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 pr-10 pl-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPages.map((p) => {
            const rotation = pageRotations[p.pageNumber] ?? p.defaultRotation;
            const isBroken = Boolean(brokenImages[p.pageNumber]);
            return (
              <div
                key={p.pageNumber}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden flex flex-col"
              >
                <div className="relative bg-slate-100 dark:bg-slate-900 aspect-[3/4] overflow-hidden flex items-center justify-center">
                  {isBroken ? (
                    <div className="p-4 text-center text-xs font-bold text-slate-500">
                      تعذر عرض الصورة ({p.printedLabel})
                    </div>
                  ) : (
                    <img
                      src={p.imagePath}
                      alt={`${SUBJECT_KNOWLEDGE_COURSE_NAME} - ${p.printedLabel}`}
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [p.pageNumber]: true }))
                      }
                      onClick={() => {
                        setZoom(1);
                        setLightboxPageNo(p.pageNumber);
                      }}
                      className="w-full h-full object-contain cursor-zoom-in transition-transform duration-200"
                      style={{ transform: `rotate(${rotation}deg)` }}
                      loading="lazy"
                    />
                  )}
                  <span className="absolute top-2 right-2 rounded-lg bg-[#0A192F]/90 text-[#F5DC8B] px-2.5 py-1 text-[11px] font-extrabold">
                    {p.printedLabel}
                  </span>
                  <div className="absolute bottom-2 left-2 flex items-center gap-1">
                    <button
                      type="button"
                      title="تدوير يمين"
                      onClick={() =>
                        setPageRotations((prev) => ({
                          ...prev,
                          [p.pageNumber]: stepRotation(rotation, 1),
                        }))
                      }
                      className="w-7 h-7 rounded-lg bg-[#0A192F]/80 text-white flex items-center justify-center hover:bg-[#0A192F]"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="p-3.5 space-y-1 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                    <span className="text-[#9A721C] dark:text-[#D4AF37]">{p.sectionLabel}</span>
                    <span className="text-slate-500">{p.questionRange}</span>
                  </div>
                  <h4 className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                    {p.topicLabel}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {p.summaryNote}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {lightboxPage && (
          <div className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-5xl flex items-center justify-between gap-2 text-white mb-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#F5DC8B]">
                  {lightboxPage.printedLabel} · {lightboxPage.sectionLabel}
                </p>
                <p className="text-sm font-extrabold truncate">{lightboxPage.topicLabel}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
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
                  onClick={() =>
                    setPageRotations((prev) => ({
                      ...prev,
                      [lightboxPage.pageNumber]: stepRotation(
                        prev[lightboxPage.pageNumber] ?? lightboxPage.defaultRotation,
                        -1
                      ),
                    }))
                  }
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPageNo(null)}
                  className="p-2 rounded-lg bg-rose-600 hover:bg-rose-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 w-full max-w-5xl overflow-auto flex items-center justify-center">
              <img
                src={lightboxPage.imagePath}
                alt={lightboxPage.topicLabel}
                style={{
                  transform: `scale(${zoom}) rotate(${
                    pageRotations[lightboxPage.pageNumber] ?? lightboxPage.defaultRotation
                  }deg)`,
                }}
                className="max-h-[75vh] object-contain transition-transform"
              />
            </div>
            <div className="flex items-center gap-3 mt-3">
              <button
                type="button"
                disabled={lightboxPage.pageNumber <= 0}
                onClick={() => setLightboxPageNo((n) => (n === null ? null : Math.max(0, n - 1)))}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابقة</span>
              </button>
              <span className="text-xs font-bold text-slate-300">
                {lightboxPage.pageNumber + 1} / {SUBJECT_KNOWLEDGE_BOOKLET_PAGES.length}
              </span>
              <button
                type="button"
                disabled={lightboxPage.pageNumber >= SUBJECT_KNOWLEDGE_BOOKLET_PAGES.length - 1}
                onClick={() =>
                  setLightboxPageNo((n) =>
                    n === null ? null : Math.min(SUBJECT_KNOWLEDGE_BOOKLET_PAGES.length - 1, n + 1)
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold disabled:opacity-40"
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
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#C89B3C]/50 bg-[#0A192F] text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#F5DC8B]">
            سلسلة لوحات الكمبيوتر (5 لوحات Word نظيفة) — {SUBJECT_KNOWLEDGE_BOOKLET_META.title}
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            مصممة بخط كمبيوتر Cairo واضح ومنسق كملفات Word قابلة للتحميل كصور عالية الدقة أو ملف PDF واحد كامل.
          </p>
        </div>
        <button
          type="button"
          disabled={exportingPdf}
          onClick={() => void handleDownloadAllPdf()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2.5 text-xs font-extrabold hover:bg-[#D4AF37] disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          <span>{exportingPdf ? 'جاري إنشاء ملف PDF...' : 'تحميل جميع اللوحات PDF'}</span>
        </button>
      </div>

      {/* POSTER 1: Concept, Comparison & Content Elements */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 1: {SKS_POSTER_META[0].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === SKS_POSTER_META[0].id}
            onClick={() => void handleDownloadPoster(SKS_POSTER_META[0].id, SKS_POSTER_META[0].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[SKS_POSTER_META[0].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(1, SKS_POSTER_META[0].title)}
          <div className="p-6 space-y-5">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#0A192F] text-[#F5DC8B]">
                    <th className="p-2.5 border border-slate-300 text-right font-extrabold w-1/5">وجه المقارنة</th>
                    <th className="p-2.5 border border-slate-300 text-right font-extrabold w-2/5">المادة الدراسية</th>
                    <th className="p-2.5 border border-slate-300 text-right font-extrabold w-2/5">المنهج المدرسي</th>
                  </tr>
                </thead>
                <tbody>
                  {SKS_CONCEPT_COMPARISON.map((row, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="p-2.5 border border-slate-300 font-extrabold text-[#0A192F]">{row.dimension}</td>
                      <td className="p-2.5 border border-slate-300 leading-relaxed">{row.subject}</td>
                      <td className="p-2.5 border border-slate-300 leading-relaxed">{row.curriculum}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#0A192F] border-r-4 border-[#C89B3C] pr-2.5">
                عناصر محتوى المادة الدراسية الستة
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SKS_CONTENT_ELEMENTS.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1"
                  >
                    <p className="text-xs font-extrabold text-[#0A192F]">{idx + 1}. {item.title}</p>
                    <p className="text-xs text-slate-700 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 2: Characteristics */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 2: {SKS_POSTER_META[1].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === SKS_POSTER_META[1].id}
            onClick={() => void handleDownloadPoster(SKS_POSTER_META[1].id, SKS_POSTER_META[1].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[SKS_POSTER_META[1].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(2, SKS_POSTER_META[1].title)}
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {SKS_CHARACTERISTICS.map((c) => (
              <div
                key={c.num}
                className="rounded-xl border-2 border-[#0A192F]/15 bg-slate-50 p-4 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-[#0A192F] text-[#F5DC8B] font-extrabold text-xs flex items-center justify-center shrink-0">
                    {c.num}
                  </span>
                  <h4 className="text-sm font-extrabold text-[#0A192F]">{c.name}</h4>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{c.desc}</p>
              </div>
            ))}
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 3: Factors & Selection Criteria */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 3: {SKS_POSTER_META[2].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === SKS_POSTER_META[2].id}
            onClick={() => void handleDownloadPoster(SKS_POSTER_META[2].id, SKS_POSTER_META[2].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[SKS_POSTER_META[2].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(3, SKS_POSTER_META[2].title)}
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {SKS_SELECTION_FACTORS_AND_CRITERIA.map((blk, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <h4 className="text-sm font-extrabold text-[#0A192F] border-b-2 border-[#C89B3C] pb-1.5">
                  {blk.group}
                </h4>
                <ul className="space-y-2 text-xs text-slate-800 leading-relaxed list-disc pr-4">
                  {blk.items.map((it, j) => (
                    <li key={j}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 4: Selection Steps, Organizing Principles, Integration Approaches & Criteria */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 4: {SKS_POSTER_META[3].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === SKS_POSTER_META[3].id}
            onClick={() => void handleDownloadPoster(SKS_POSTER_META[3].id, SKS_POSTER_META[3].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[SKS_POSTER_META[3].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(4, SKS_POSTER_META[3].title)}
          <div className="p-6 space-y-5">
            <div>
              <h4 className="text-sm font-extrabold text-[#0A192F] border-r-4 border-[#C89B3C] pr-2.5 mb-2.5">
                إجراءات اختيار وتنظيم المحتوى (بالترتيب)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {SKS_SELECTION_STEPS.map((st) => (
                  <div key={st.step} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                    <span className="inline-block rounded-md bg-[#0A192F] text-[#F5DC8B] px-2 py-0.5 text-[11px] font-extrabold">
                      خطوة {st.step}
                    </span>
                    <p className="text-xs font-extrabold text-[#0A192F]">{st.title}</p>
                    <p className="text-[11px] text-slate-700 leading-relaxed">{st.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-amber-50/50 p-4 space-y-2">
                <h4 className="text-xs font-extrabold text-[#0A192F]">معايير تنظيم المحتوى الخمسة</h4>
                <ul className="space-y-1.5 text-xs text-slate-800 leading-relaxed">
                  {SKS_ORGANIZATION_CRITERIA.map((cr, idx) => (
                    <li key={idx}>
                      <span className="font-extrabold text-[#0A192F]">{cr.name}:</span> {cr.desc}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <h4 className="text-xs font-extrabold text-[#0A192F]">مداخل تحقيق التكامل الأربعة</h4>
                <ul className="space-y-1.5 text-xs text-slate-800 leading-relaxed">
                  {SKS_INTEGRATION_APPROACHES.map((ap, idx) => (
                    <li key={idx}>
                      <span className="font-extrabold text-[#0A192F]">{ap.name}:</span> {ap.desc}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 5: 4 Essay Model Answers (Pages 13–14) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 5: {SKS_POSTER_META[4].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === SKS_POSTER_META[4].id}
            onClick={() => void handleDownloadPoster(SKS_POSTER_META[4].id, SKS_POSTER_META[4].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[SKS_POSTER_META[4].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(5, SKS_POSTER_META[4].title)}
          <div className="p-6 space-y-4">
            {SKS_ESSAY_MODELS.map((es) => (
              <div key={es.id} className="rounded-xl border border-slate-300 bg-white overflow-hidden">
                <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-extrabold text-[#0A192F]">{es.title}</h4>
                  <span className="rounded-md bg-[#C89B3C]/20 text-[#8A661B] px-2 py-0.5 text-[10px] font-extrabold shrink-0">
                    ص {es.page}
                  </span>
                </div>
                <ol className="p-4 list-decimal pr-8 space-y-1.5 text-xs text-slate-800 leading-relaxed">
                  {es.points.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          {renderPosterFooter()}
        </div>
      </div>
    </div>
  );
};
