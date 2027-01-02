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
  TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_META,
  TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES,
  TSK1_AI_IMPORTANCE_POINTS,
  TSK1_BLENDED_CHARACTERISTICS,
  TSK1_BLENDED_GOALS,
  TSK1_CORRECTIONS_LOG,
  TSK1_ESSAY_MODELS,
  TSK1_STRATEGIES_OVERVIEW,
  TSK1_STRATEGY_CONDITIONS,
  type TeachingSubjectKnowledge1BookletPageEntry,
} from '../../data/teachingSubjectKnowledge1BookletPages';
import { TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME } from '../../data/teachingSubjectKnowledge1Questions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface TeachingSubjectKnowledge1Branding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface TeachingSubjectKnowledge1InfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: TeachingSubjectKnowledge1Branding;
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

const TSK1_POSTER_META = [
  { id: 'tsk1_poster_1', num: 1, title: 'مقارنة استراتيجيات تدريس المعارف والمهارات الأربع', file: '01-مقارنة-الاستراتيجيات' },
  { id: 'tsk1_poster_2', num: 2, title: 'التعلم المدمج: المفهوم والخصائص (8) والأهداف (12)', file: '02-التعلم-المدمج' },
  { id: 'tsk1_poster_3', num: 3, title: 'شروط استراتيجيات التدريس (10) وأهمية مدخل الذكاء الاصطناعي (13)', file: '03-الشروط-والذكاء-الاصطناعي' },
  { id: 'tsk1_poster_4', num: 4, title: 'الأسئلة المقالية النموذجية (ص 17–20) وسجل التصحيحات العلمية', file: '04-المقالي-وسجل-التصحيحات' },
];

export const TeachingSubjectKnowledge1InfographicContent: React.FC<
  TeachingSubjectKnowledge1InfographicContentProps
> = ({ ctx, branding, activeTab }) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'cover' | 'mcq' | 'tf' | 'essay'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.filter((p) => {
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

  const lightboxPage: TeachingSubjectKnowledge1BookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) ||
          null,
    [lightboxPageNo]
  );

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      if (e.key === 'ArrowLeft') {
        setLightboxPageNo((prev) =>
          prev === null
            ? null
            : Math.min(TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.length - 1, prev + 1)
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
      for (const meta of TSK1_POSTER_META) {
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
        pdf.save('إنفوجرافيك-تدريس-معارف-ومهارات-المادة-1.pdf');
        ctx.notify('success', 'تم تجهيز وتحميل ملف PDF الكامل لجميع اللوحات (4 لوحات).');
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
            {TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME} — مسار 2 / 431 · الدبلوم العام في التربية
          </p>
          <h3 className="text-lg font-extrabold leading-snug text-white">{title}</h3>
        </div>
      </div>
      <div className="text-left shrink-0">
        <span className="inline-block rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1 text-xs font-extrabold">
          لوحة {num} / {TSK1_POSTER_META.length}
        </span>
      </div>
    </div>
  );

  const renderPosterFooter = () => (
    <div className="bg-slate-50 border-t border-slate-200 px-6 py-2.5 flex items-center justify-between text-[11px] font-bold text-slate-600">
      <span>
        {branding.teacherName} — {branding.roleTitle}
      </span>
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
                {TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_META.title} — المذكرة الأصلية المصوّرة (
                {TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.length} صورة)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_META.sourceNote}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `الكل (${TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.length})`],
                  ['cover', 'الغلاف (1)'],
                  ['mcq', 'اختر (9)'],
                  ['tf', 'ص/خ (7)'],
                  ['essay', 'مقالي (4)'],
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
                      alt={`${TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME} - ${p.printedLabel}`}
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
                {lightboxPage.pageNumber + 1} / {TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.length}
              </span>
              <button
                type="button"
                disabled={
                  lightboxPage.pageNumber >= TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.length - 1
                }
                onClick={() =>
                  setLightboxPageNo((n) =>
                    n === null
                      ? null
                      : Math.min(TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_PAGES.length - 1, n + 1)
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
            سلسلة لوحات الكمبيوتر (4 لوحات Word نظيفة) —{' '}
            {TEACHING_SUBJECT_KNOWLEDGE_1_BOOKLET_META.title}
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

      {/* POSTER 1: Strategies Comparison Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 1: {TSK1_POSTER_META[0].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === TSK1_POSTER_META[0].id}
            onClick={() => void handleDownloadPoster(TSK1_POSTER_META[0].id, TSK1_POSTER_META[0].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[TSK1_POSTER_META[0].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(1, TSK1_POSTER_META[0].title)}
          <div className="p-6 overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-[#0A192F] text-[#F5DC8B]">
                  <th className="p-2.5 border border-slate-300 text-right font-extrabold">المدخل / الاستراتيجية</th>
                  <th className="p-2.5 border border-slate-300 text-right font-extrabold">المسميات والأساليب المرتبطة</th>
                  <th className="p-2.5 border border-slate-300 text-right font-extrabold">الفكرة الأساسية</th>
                  <th className="p-2.5 border border-slate-300 text-right font-extrabold">أدوار المعلم والمتعلم</th>
                </tr>
              </thead>
              <tbody>
                {TSK1_STRATEGIES_OVERVIEW.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="p-2.5 border border-slate-300 font-extrabold text-[#0A192F]">{row.name}</td>
                    <td className="p-2.5 border border-slate-300 leading-relaxed">{row.aliases}</td>
                    <td className="p-2.5 border border-slate-300 leading-relaxed">{row.focus}</td>
                    <td className="p-2.5 border border-slate-300 leading-relaxed">{row.roles}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 2: Blended Learning */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 2: {TSK1_POSTER_META[1].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === TSK1_POSTER_META[1].id}
            onClick={() => void handleDownloadPoster(TSK1_POSTER_META[1].id, TSK1_POSTER_META[1].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[TSK1_POSTER_META[1].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(2, TSK1_POSTER_META[1].title)}
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#0A192F] border-b-2 border-[#C89B3C] pb-1.5">
                خصائص التعلم المدمج الثمانية
              </h4>
              <ul className="list-disc pr-5 space-y-1.5 text-xs text-slate-800 leading-relaxed">
                {TSK1_BLENDED_CHARACTERISTICS.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-amber-50/50 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#0A192F] border-b-2 border-[#C89B3C] pb-1.5">
                أهداف التعلم المدمج الاثنا عشر
              </h4>
              <ol className="list-decimal pr-5 space-y-1.5 text-xs text-slate-800 leading-relaxed">
                {TSK1_BLENDED_GOALS.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ol>
            </div>
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 3: Strategy Conditions & AI Importance */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 3: {TSK1_POSTER_META[2].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === TSK1_POSTER_META[2].id}
            onClick={() => void handleDownloadPoster(TSK1_POSTER_META[2].id, TSK1_POSTER_META[2].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[TSK1_POSTER_META[2].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(3, TSK1_POSTER_META[2].title)}
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#0A192F] border-b-2 border-[#C89B3C] pb-1.5">
                شروط استراتيجيات تدريس المعارف والمهارات (10 شروط)
              </h4>
              <ol className="list-decimal pr-5 space-y-1.5 text-xs text-slate-800 leading-relaxed">
                {TSK1_STRATEGY_CONDITIONS.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-slate-200 bg-emerald-50/40 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-[#0A192F] border-b-2 border-[#C89B3C] pb-1.5">
                أهمية مدخل التدريس القائم على الذكاء الاصطناعي (13 نقطة)
              </h4>
              <ol className="list-decimal pr-5 space-y-1.5 text-xs text-slate-800 leading-relaxed">
                {TSK1_AI_IMPORTANCE_POINTS.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ol>
            </div>
          </div>
          {renderPosterFooter()}
        </div>
      </div>

      {/* POSTER 4: Essay Models + Transparent Corrections Log */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            اللوحة 4: {TSK1_POSTER_META[3].title}
          </span>
          <button
            type="button"
            disabled={exportingPosterId === TSK1_POSTER_META[3].id}
            onClick={() => void handleDownloadPoster(TSK1_POSTER_META[3].id, TSK1_POSTER_META[3].file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل PNG</span>
          </button>
        </div>
        <div
          ref={(el) => {
            posterRefs.current[TSK1_POSTER_META[3].id] = el;
          }}
          style={PRINT_SHEET_STYLE}
          className="rounded-2xl overflow-hidden border border-slate-300 shadow-sm text-slate-900"
        >
          {renderPosterHeader(4, TSK1_POSTER_META[3].title)}
          <div className="p-6 space-y-4">
            {TSK1_ESSAY_MODELS.map((es) => (
              <div key={es.id} className="rounded-xl border border-slate-300 bg-white overflow-hidden">
                <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-extrabold text-[#0A192F]">{es.title}</h4>
                  <span className="rounded-md bg-[#C89B3C]/20 text-[#8A661B] px-2 py-0.5 text-[10px] font-extrabold shrink-0">
                    ص {es.page}
                  </span>
                </div>
                <ol className="p-4 list-decimal pr-8 space-y-1 text-xs text-slate-800 leading-relaxed">
                  {es.points.slice(0, 6).map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                  {es.points.length > 6 && (
                    <li className="text-slate-500 font-semibold">
                      ... وباقي العناصر موضحة بالتفصيل في اللوحتين 2 و 3 أعلاه ({es.points.length} عنصراً إجمالاً).
                    </li>
                  )}
                </ol>
              </div>
            ))}
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-[#8A661B]">
                سجل المراجعة والتصحيحات العلمية التي تم تطبيقها على الملزمة
              </h4>
              <ul className="list-disc pr-5 space-y-1 text-xs text-slate-800 leading-relaxed">
                {TSK1_CORRECTIONS_LOG.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          </div>
          {renderPosterFooter()}
        </div>
      </div>
    </div>
  );
};
