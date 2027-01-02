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
  EDU_THOUGHT_APPS_BOOKLET_META,
  EDU_THOUGHT_APPS_BOOKLET_PAGES,
  ETA_BEREDAY_STEPS,
  ETA_COMPARATIVE_STAGES,
  ETA_CRITICISM_COMPARISON,
  ETA_EPSTEIN_TYPES,
  ETA_EXAM_TRAPS,
  ETA_FAMILY_SCHOOL_MODELS,
  ETA_HISTORY_ELEMENTS,
  ETA_KNOWLEDGE_STAGES,
  ETA_SOCIAL_CONTROL_THEORIES,
  ETA_STUDY_METHODS,
  ETA_SYSTEMS_COMPONENTS,
  ETA_VALUES_COMPONENTS,
  type EduThoughtAppsBookletPageEntry,
} from '../../data/eduThoughtAppsBookletPages';
import { EDU_THOUGHT_APPS_COURSE_NAME } from '../../data/eduThoughtAppsQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface EduThoughtAppsBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface EduThoughtAppsInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: EduThoughtAppsBranding;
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

const ETA_POSTER_META = [
  { id: 'eta_poster_1', num: 1, title: 'مفهوم النظام ومدخل تحليل النظم (ص 21)', file: '01-مدخل-تحليل-النظم' },
  { id: 'eta_poster_2', num: 2, title: 'عناصر علم التاريخ والمنهج التاريخي والنقد (ص 22–23)', file: '02-عناصر-التاريخ-والنقد-التاريخي' },
  { id: 'eta_poster_3', num: 3, title: 'طرق دراسة الفكر ومراحل المعرفة الـ 7 (ص 23–25)', file: '03-طرق-الدراسة-ومراحل-المعرفة' },
  { id: 'eta_poster_4', num: 4, title: 'مراحل التربية المقارنة ومنهج بيريداي (ص 25–27)', file: '04-التربية-المقارنة-وبيريداي' },
  { id: 'eta_poster_5', num: 5, title: 'نظريات الضبط الاجتماعي: روس ولابير وبارسونز (ص 27–29)', file: '05-نظريات-الضبط-الاجتماعي' },
  { id: 'eta_poster_6', num: 6, title: 'نماذج التواصل بين المدرسة والأسرة وإبتسين (ص 29–31)', file: '06-نماذج-التواصل-وإبتسين' },
  { id: 'eta_poster_7', num: 7, title: 'مكونات قيم مهنة التعليم وفخاخ الامتحان (ص 31 + تنبيهات)', file: '07-قيم-المهنة-وفخاخ-الامتحان' },
];

export const EduThoughtAppsInfographicContent: React.FC<EduThoughtAppsInfographicContentProps> = ({
  ctx,
  branding,
  activeTab,
}) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'cover' | 'tf' | 'summary'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EDU_THOUGHT_APPS_BOOKLET_PAGES.filter((p) => {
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

  const lightboxPage: EduThoughtAppsBookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : EDU_THOUGHT_APPS_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      if (e.key === 'ArrowLeft') {
        setLightboxPageNo((prev) =>
          prev === null ? null : Math.min(EDU_THOUGHT_APPS_BOOKLET_PAGES.length - 1, prev + 1)
        );
      }
      if (e.key === 'ArrowRight') {
        setLightboxPageNo((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPageNo]);

  const handleDownloadPoster = async (posterId: string, fileName: string) => {
    const node = posterRefs.current[posterId];
    if (!node || exportingPosterId) return;
    setExportingPosterId(posterId);
    try {
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#FFFFFF',
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `تطبيقات-الفكر-التربوي-${fileName}.png`;
      a.click();
      ctx.notify('success', `تم تحميل لوحة «${fileName}» بصيغة PNG عالية الدقة.`);
    } catch {
      ctx.notify('error', 'تعذر تصدير اللوحة كصورة.');
    } finally {
      setExportingPosterId(null);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      let added = 0;

      for (const meta of ETA_POSTER_META) {
        const node = posterRefs.current[meta.id];
        if (!node) continue;
        const imgUrl = await toPng(node, {
          cacheBust: true,
          pixelRatio: 2,
          backgroundColor: '#FFFFFF',
        });
        const img = new Image();
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej(new Error('img'));
          img.src = imgUrl;
        });
        const ratio = Math.min((pageW - 36) / img.width, (pageH - 36) / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        if (added > 0) pdf.addPage();
        pdf.addImage(imgUrl, 'PNG', (pageW - w) / 2, (pageH - h) / 2, w, h);
        added++;
      }

      pdf.save('سلسلة-إنفوجرافيك-تطبيقات-الفكر-التربوي-7-لوحات.pdf');
      ctx.notify('success', 'تم تصدير جميع اللوحات الـ 7 في ملف PDF واحد جاهز للطباعة.');
    } catch {
      ctx.notify('error', 'تعذر بناء ملف الـ PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const renderPosterShell = (
    posterId: string,
    num: number,
    title: string,
    subtitle: string,
    fileName: string,
    children: React.ReactNode
  ) => (
    <article key={posterId} id={posterId} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <span className="text-xs font-bold text-[#0A192F] dark:text-slate-100">
          لوحة {num} / 7 — {title}
        </span>
        <button
          type="button"
          disabled={exportingPosterId === posterId}
          onClick={() => void handleDownloadPoster(posterId, fileName)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C]/60 bg-white dark:bg-slate-900 hover:bg-[#C89B3C]/10 px-3 py-1.5 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exportingPosterId === posterId ? 'جاري التصدير...' : 'تحميل PNG'}</span>
        </button>
      </div>

      <div
        ref={(el) => {
          posterRefs.current[posterId] = el;
        }}
        dir="rtl"
        style={PRINT_SHEET_STYLE}
        className="rounded-2xl border-2 border-[#0A192F] overflow-hidden shadow-md text-[#0A192F]"
      >
        {/* Header */}
        <header className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between gap-4 border-b-4 border-[#C89B3C]">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-bold text-[#D4AF37] tracking-wide">
              {EDU_THOUGHT_APPS_COURSE_NAME} — مسار 2 / 431 · الدبلوم العام في التربية
            </p>
            <h3 className="text-lg sm:text-xl font-extrabold leading-snug">{title}</h3>
            <p className="text-[11px] text-slate-200">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-left">
              <p className="text-xs font-extrabold text-[#D4AF37]">{branding.teacherName}</p>
              <p className="text-[10px] text-slate-300">{branding.roleTitle}</p>
              <p className="text-[10px] text-slate-200 tabular-nums" dir="ltr">
                {branding.phones}
              </p>
            </div>
            {branding.logoDataUrl && (
              <img
                src={branding.logoDataUrl}
                alt="شعار المنصة"
                className="w-11 h-11 rounded-full border-2 border-[#D4AF37] bg-white object-cover"
              />
            )}
          </div>
        </header>

        {/* Body */}
        <div className="p-5 space-y-4 text-[12.5px] leading-relaxed">{children}</div>

        {/* Footer */}
        <footer className="bg-slate-50 border-t border-slate-200 px-5 py-2.5 flex items-center justify-between gap-3 text-[10.5px] text-slate-600">
          <span className="font-bold text-[#0A192F]">
            {branding.footerTag} · مكتبة بايونيرز (د. أحمد ماهر حسن)
          </span>
          <span className="tabular-nums font-semibold">لوحة {num} من 7</span>
        </footer>
      </div>
    </article>
  );

  if (activeTab === 'reference_pages') {
    return (
      <section className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', `الكل (${EDU_THOUGHT_APPS_BOOKLET_PAGES.length})`],
                ['cover', 'الغلاف (1)'],
                ['tf', 'صح وخطأ (20)'],
                ['summary', 'ملخصات نظرية (11)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSectionFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  sectionFilter === key
                    ? 'bg-[#0A192F] text-[#D4AF37] border border-[#C89B3C]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم الصفحة أو الموضوع..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pr-9 pl-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#C89B3C]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPages.map((p) => {
            const rot = pageRotations[p.pageNumber] ?? p.defaultRotation;
            const isBroken = brokenImages[p.pageNumber];
            return (
              <div
                key={p.pageNumber}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-sm flex flex-col"
              >
                <div className="bg-[#0A192F] text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#D4AF37]">{p.printedLabel}</span>
                  <span className="text-[11px] text-slate-200 truncate">{p.sectionLabel}</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLightboxPageNo(p.pageNumber);
                    setLightboxZoom(1);
                  }}
                  className="relative bg-slate-100 dark:bg-slate-800 aspect-[3/4] overflow-hidden flex items-center justify-center group"
                >
                  {isBroken ? (
                    <span className="text-xs text-slate-500 p-4 text-center">تعذر تحميل الصورة</span>
                  ) : (
                    <img
                      src={p.imagePath}
                      alt={`${EDU_THOUGHT_APPS_COURSE_NAME} - ${p.printedLabel}`}
                      loading="lazy"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [p.pageNumber]: true }))
                      }
                      style={{ transform: `rotate(${rot}deg)` }}
                      className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  )}
                </button>

                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#0A192F] dark:text-slate-100">
                      {p.topicLabel}
                    </p>
                    <p className="text-[11px] text-[#C89B3C] font-semibold">{p.questionRange}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {p.summaryNote}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxPageNo(p.pageNumber);
                        setLightboxZoom(1);
                      }}
                      className="text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] hover:underline"
                    >
                      تكبير الصورة
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="تدوير لليسار"
                        onClick={() =>
                          setPageRotations((prev) => ({
                            ...prev,
                            [p.pageNumber]: stepRotation(rot, -1),
                          }))
                        }
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="تدوير لليمين"
                        onClick={() =>
                          setPageRotations((prev) => ({
                            ...prev,
                            [p.pageNumber]: stepRotation(rot, 1),
                          }))
                        }
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Lightbox */}
        {lightboxPage && (
          <div className="fixed inset-0 z-50 bg-black/90 flex flex-col p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-white pb-3 border-b border-white/15">
              <div>
                <p className="text-sm font-bold text-[#D4AF37]">
                  {lightboxPage.printedLabel} — {lightboxPage.topicLabel}
                </p>
                <p className="text-[11px] text-slate-300">{lightboxPage.questionRange}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxZoom((z) => (z === 2 ? 1.5 : z === 1.5 ? 1 : 1))
                  }
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold tabular-nums w-10 text-center">
                  {Math.round(lightboxZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 2))
                  }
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
                        1
                      ),
                    }))
                  }
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPageNo(null)}
                  className="p-2 rounded-lg bg-red-600/80 hover:bg-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto flex items-center justify-center relative py-4">
              <img
                src={lightboxPage.imagePath}
                alt={lightboxPage.printedLabel}
                style={{
                  transform: `rotate(${
                    pageRotations[lightboxPage.pageNumber] ?? lightboxPage.defaultRotation
                  }deg) scale(${lightboxZoom})`,
                }}
                className="max-h-full max-w-full object-contain transition-transform duration-200"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/15 text-white">
              <button
                type="button"
                disabled={lightboxPage.pageNumber <= 0}
                onClick={() =>
                  setLightboxPageNo((n) => (n === null ? null : Math.max(0, n - 1)))
                }
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
                <span>الصفحة السابقة</span>
              </button>
              <span className="text-xs text-slate-300 tabular-nums">
                {lightboxPage.pageNumber + 1} / {EDU_THOUGHT_APPS_BOOKLET_PAGES.length}
              </span>
              <button
                type="button"
                disabled={lightboxPage.pageNumber >= EDU_THOUGHT_APPS_BOOKLET_PAGES.length - 1}
                onClick={() =>
                  setLightboxPageNo((n) =>
                    n === null ? null : Math.min(EDU_THOUGHT_APPS_BOOKLET_PAGES.length - 1, n + 1)
                  )
                }
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold disabled:opacity-40"
              >
                <span>الصفحة التالية</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ===== Posters Tab (7 Crisp Word/Computer-Print Posters) =====
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-[#0A192F] dark:text-slate-100">
            سلسلة لوحات الكمبيوتر (7 لوحات) — {EDU_THOUGHT_APPS_BOOKLET_META.title}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            مصممة بخط كمبيوتر رسمي واضح على خلفية بيضاء (#FFFFFF) مستخرجة حرفياً من ملخصات ص 21 ← ص 31 مع تنبيهات المذكرة المطبوعة.
          </p>
        </div>
        <button
          type="button"
          disabled={exportingPdf}
          onClick={() => void handleDownloadAllPdf()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-[#D4AF37] border border-[#C89B3C] px-4 py-2 text-xs font-bold disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          <span>{exportingPdf ? 'جاري تجهيز الـ PDF...' : 'تحميل جميع اللوحات (PDF)'}</span>
        </button>
      </div>

      {/* Poster 1: Systems Approach */}
      {renderPosterShell(
        ETA_POSTER_META[0].id,
        1,
        ETA_POSTER_META[0].title,
        'ملخص منظم لمفهوم النظام ومدخل تحليل النظم — ص 21',
        ETA_POSTER_META[0].file,
        <div className="space-y-3">
          <div className="rounded-xl border border-[#0A192F]/20 bg-slate-50 p-3 text-center">
            <p className="font-extrabold text-[#0A192F] text-sm">
              مفهوم النظام: مجموعة من العناصر المترابطة في تفاعل مستمر تعمل سوياً لتحقيق هدف مشترك
            </p>
            <p className="text-slate-700 text-xs mt-1">
              مدخل تحليل النظم: أسلوب منهجي وطريقة عملية في تخطيط وتنفيذ وتقويم أي عمل لتحقيق أفضل مستوى من النتائج.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            {ETA_SYSTEMS_COMPONENTS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-300 bg-white overflow-hidden"
              >
                <div className="bg-[#0F2442] text-white px-3.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="font-bold text-[#D4AF37] text-xs">
                    {item.step}. {item.title}
                  </span>
                  <span className="text-[11px] text-slate-200">{item.subtitle}</span>
                </div>
                <ul className="p-3 space-y-1 list-disc list-inside text-slate-800">
                  {item.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Poster 2: History Elements & Criticism */}
      {renderPosterShell(
        ETA_POSTER_META[1].id,
        2,
        ETA_POSTER_META[1].title,
        'العناصر الخمسة لعلم التاريخ + الموضوعية + مقارنة النقد الخارجي والداخلي',
        ETA_POSTER_META[1].file,
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {ETA_HISTORY_ELEMENTS.map((el) => (
              <div
                key={el.num}
                className="rounded-xl border border-[#C89B3C]/60 bg-slate-50 p-2.5 space-y-1"
              >
                <div className="font-extrabold text-[#0A192F] text-xs flex items-center gap-1.5">
                  <span className="inline-flex w-5 h-5 rounded-md bg-[#0A192F] text-[#D4AF37] items-center justify-center text-[11px]">
                    {el.num}
                  </span>
                  <span>{el.name}</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">{el.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-300 bg-slate-50 p-3">
            <p className="font-extrabold text-[#0A192F] text-xs mb-1">
              نوعا الموضوعية في التفسير التاريخي (ص 23):
            </p>
            <p className="text-[11.5px] text-slate-800">
              <strong>1) موضوعية الزمان والمكان:</strong> لا تنظر للشخصية فقط بل للزمان والمكان.{' '}
              <strong>2) موضوعية الحكم:</strong> حياد المؤرخ والحكم من خلال الوثائق والمذكرات لا المشاعر الشخصية.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ETA_CRITICISM_COMPARISON.map((col, idx) => (
              <div
                key={col.axis}
                className="rounded-xl border border-slate-300 overflow-hidden"
              >
                <div
                  className={`px-3.5 py-2 font-bold text-xs text-white ${
                    idx === 0 ? 'bg-[#0A192F]' : 'bg-[#7C2D12]'
                  }`}
                >
                  {col.axis}
                </div>
                <ul className="p-3 space-y-1.5 list-decimal list-inside text-[11.5px] text-slate-800">
                  {col.items.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Poster 3: Study Methods & Knowledge Stages */}
      {renderPosterShell(
        ETA_POSTER_META[2].id,
        3,
        ETA_POSTER_META[2].title,
        'الطرق الأربع لدراسة الفكر التربوي + مراحل اكتساب المعرفة السبع عبر التاريخ البشري',
        ETA_POSTER_META[2].file,
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="bg-[#0A192F] text-[#D4AF37]">
                  <th className="border border-slate-300 px-3 py-2 text-right">الطريقة</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">المفهوم</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">المميزات</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">العيوب</th>
                </tr>
              </thead>
              <tbody>
                {ETA_STUDY_METHODS.map((row, idx) => (
                  <tr key={row.method} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="border border-slate-300 px-3 py-2 font-bold text-[#0A192F]">
                      {row.method}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">{row.concept}</td>
                    <td className="border border-slate-300 px-3 py-2 text-emerald-900">{row.pros}</td>
                    <td className="border border-slate-300 px-3 py-2 text-rose-900">{row.cons}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h4 className="font-extrabold text-[#0A192F] text-xs mb-2">
              مراحل الحصول على المعرفة عبر التاريخ البشري (أ ← ز):
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ETA_KNOWLEDGE_STAGES.map((st) => (
                <div
                  key={st.code}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 flex items-start gap-2.5"
                >
                  <span className="shrink-0 w-6 h-6 rounded-md bg-[#0A192F] text-[#D4AF37] font-bold text-xs flex items-center justify-center">
                    {st.code}
                  </span>
                  <div>
                    <p className="font-bold text-[#0A192F] text-xs">{st.stage}</p>
                    <p className="text-[11px] text-slate-700">{st.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Poster 4: Comparative Education & Bereday */}
      {renderPosterShell(
        ETA_POSTER_META[3].id,
        4,
        ETA_POSTER_META[3].title,
        'المراحل الأربع للتربية المقارنة + روادها + خطوات منهج جورج بيريداي',
        ETA_POSTER_META[3].file,
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="bg-[#0A192F] text-[#D4AF37]">
                  <th className="border border-slate-300 px-3 py-2 text-right">المرحلة</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">الفترة / الاتجاه</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">أبرز الرواد</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">جوهر المرحلة</th>
                </tr>
              </thead>
              <tbody>
                {ETA_COMPARATIVE_STAGES.map((st, idx) => (
                  <tr key={st.stage} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="border border-slate-300 px-3 py-2 font-bold text-[#0A192F]">
                      {st.stage}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">{st.era}</td>
                    <td className="border border-slate-300 px-3 py-2 font-semibold text-[#7C2D12]">
                      {st.pioneer}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">{st.essence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h4 className="font-extrabold text-[#0A192F] text-xs mb-2">
              خطوات منهج جورج بيريداي الأربع في التربية المقارنة (ص 27):
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ETA_BEREDAY_STEPS.map((b) => (
                <div
                  key={b.key}
                  className="rounded-xl border border-[#C89B3C]/70 bg-slate-50 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0A192F] text-xs">{b.name}</span>
                    <span className="px-2 py-0.5 rounded bg-[#0A192F] text-[#D4AF37] text-[10px] font-bold">
                      {b.key}
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-[#7C2D12]">«{b.alias}»</p>
                  <p className="text-[11px] text-slate-700 leading-relaxed">{b.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Poster 5: Social Control Theories */}
      {renderPosterShell(
        ETA_POSTER_META[4].id,
        5,
        ETA_POSTER_META[4].title,
        'مفهوم الضبط الاجتماعي + مقارنة نظريات روس (Ross) ولابير (LaPiere) وبارسونز (Parsons)',
        ETA_POSTER_META[4].file,
        <div className="space-y-3">
          <div className="rounded-xl border border-[#0A192F]/20 bg-slate-50 p-3 text-center">
            <p className="font-extrabold text-[#0A192F] text-xs">
              الضبط الاجتماعي: مجموعة القواعد والأنظمة التي يضعها المجتمع لجعل سلوك الأفراد منسجماً مع مصلحته وتحقيق الاستقرار والتوازن الاجتماعي.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3">
            {ETA_SOCIAL_CONTROL_THEORIES.map((th) => (
              <div key={th.scholar} className="rounded-xl border border-slate-300 overflow-hidden">
                <div className="bg-[#0F2442] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[#D4AF37] text-xs">{th.scholar}</span>
                  <span className="text-[11px] text-slate-200">{th.focus}</span>
                </div>
                <ul className="p-3 space-y-1.5 list-disc list-inside text-[12px] text-slate-800">
                  {th.points.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Poster 6: Family-School Communication & Epstein */}
      {renderPosterShell(
        ETA_POSTER_META[5].id,
        6,
        ETA_POSTER_META[5].title,
        'نماذج التواصل الحديثة الخمسة بين المدرسة والأسرة + تصنيف إبتسين (Epstein) لأنواع الآباء',
        ETA_POSTER_META[5].file,
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="font-extrabold text-[#0A192F] text-xs">
              أولاً: نماذج التواصل بين المدرسة وأولياء الأمور (ص 29–30):
            </h4>
            <div className="grid grid-cols-1 gap-2">
              {ETA_FAMILY_SCHOOL_MODELS.map((m) => (
                <div
                  key={m.model}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3"
                >
                  <span className="font-bold text-[#0A192F] text-xs sm:w-56 shrink-0">
                    {m.model}
                  </span>
                  <span className="text-[11.5px] text-slate-700">{m.desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-[#0A192F] text-xs">
              ثانياً: أنواع الآباء عند إبتسين (Epstein, 1995) — ص 30–31:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {ETA_EPSTEIN_TYPES.map((ep) => (
                <div
                  key={ep.num}
                  className="rounded-xl border border-[#C89B3C]/60 bg-slate-50 p-3 space-y-1"
                >
                  <p className="font-extrabold text-[#0A192F] text-xs">
                    {ep.num}. {ep.name}
                  </p>
                  <p className="text-[11px] text-slate-700 leading-relaxed">{ep.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Poster 7: Teaching Values & Exam Traps */}
      {renderPosterShell(
        ETA_POSTER_META[6].id,
        7,
        ETA_POSTER_META[6].title,
        'المكونات الثلاثة لقيم مهنة التعليم + أبرز الفخاخ والتنبيهات المطبعية داخل المذكرة',
        ETA_POSTER_META[6].file,
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ETA_VALUES_COMPONENTS.map((val) => (
              <div key={val.name} className="rounded-xl border-2 border-[#0A192F] overflow-hidden">
                <div className="bg-[#0A192F] text-white px-3.5 py-2">
                  <p className="font-extrabold text-[#D4AF37] text-xs">{val.name}</p>
                  <p className="text-[11px] text-slate-200">{val.criterion}</p>
                </div>
                <p className="p-3 text-[11.5px] text-slate-800 leading-relaxed">{val.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border-2 border-amber-500/70 bg-amber-50 p-4 space-y-2.5">
            <h4 className="font-extrabold text-amber-900 text-xs flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>أهم فخاخ الامتحان والتنبيهات المطبعية المرصودة في المذكرة:</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {ETA_EXAM_TRAPS.map((trap) => (
                <div
                  key={trap.ref}
                  className="rounded-lg border border-amber-300 bg-white p-2.5 space-y-1"
                >
                  <p className="text-[11px] font-extrabold text-[#7C2D12]">
                    {trap.ref} — {trap.text}
                  </p>
                  <p className="text-[11px] text-slate-700 leading-relaxed">{trap.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
