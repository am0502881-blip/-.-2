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
  EDU_RESEARCH_ACTION_BOOKLET_META,
  EDU_RESEARCH_ACTION_BOOKLET_PAGES,
  ERA_EXAM_TRAPS,
  ERA_KNOWLEDGE_AND_CONCEPTS,
  ERA_MODEL_ESSAYS,
  ERA_RESEARCH_CLASSIFICATIONS,
  type EduResearchActionBookletPageEntry,
} from '../../data/eduResearchActionBookletPages';
import { EDU_RESEARCH_ACTION_COURSE_NAME } from '../../data/eduResearchActionQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface EduResearchActionBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface EduResearchActionInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: EduResearchActionBranding;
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

const ERA_POSTER_META = [
  { id: 'era_poster_1', num: 1, title: 'أسس العلم والمنهج العلمي ومستويات المعرفة', file: '01-العلم-والمنهج-ومستويات-المعرفة' },
  { id: 'era_poster_2', num: 2, title: 'تصنيفات وأنواع البحوث التربوية (جدول مقارن)', file: '02-تصنيفات-البحوث-التربوية' },
  { id: 'era_poster_3', num: 3, title: 'مشكلة البحث ومصادرها (مقالي نموذجي س 1–7)', file: '03-مشكلة-البحث-ومصادرها' },
  { id: 'era_poster_4', num: 4, title: 'الملاحظة العلمية: الأنواع والمميزات والعيوب (س 8–12)', file: '04-الملاحظة-العلمية' },
  { id: 'era_poster_5', num: 5, title: 'المقابلة العلمية: الأنواع والإجراءات والعيوب (س 13–22)', file: '05-المقابلة-العلمية' },
  { id: 'era_poster_6', num: 6, title: 'أدوات البحث وبحوث الفعل وفخاخ الامتحان (س 23–26)', file: '06-أدوات-البحث-وبحوث-الفعل-وفخاخ-الامتحان' },
];

export const EduResearchActionInfographicContent: React.FC<EduResearchActionInfographicContentProps> = ({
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
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EDU_RESEARCH_ACTION_BOOKLET_PAGES.filter((p) => {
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

  const lightboxPage: EduResearchActionBookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : EDU_RESEARCH_ACTION_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      if (e.key === 'ArrowLeft') {
        setLightboxPageNo((prev) =>
          prev === null ? null : Math.min(EDU_RESEARCH_ACTION_BOOKLET_PAGES.length - 1, prev + 1)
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
      a.download = `البحث-التربوي-وبحوث-الفعل-${fileName}.png`;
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

      for (const meta of ERA_POSTER_META) {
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

      pdf.save('سلسلة-إنفوجرافيك-البحث-التربوي-وبحوث-الفعل-6-لوحات.pdf');
      ctx.notify('success', 'تم تصدير جميع اللوحات الـ 6 في ملف PDF واحد جاهز للطباعة.');
    } catch {
      ctx.notify('error', 'تعذر بناء ملف الـ PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const renderHeaderFooter = (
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
          لوحة {num} / 6 — {title}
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
        className="rounded-xl border-2 border-[#0A192F] p-5 sm:p-7 text-[#0A192F] shadow-sm space-y-5"
      >
        {/* Crisp Word-Style Branded Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b-2 border-[#C89B3C]">
          <div className="flex items-center gap-3">
            {branding.logoDataUrl ? (
              <img
                src={branding.logoDataUrl}
                alt="شعار المنصة"
                className="w-11 h-11 rounded-lg object-cover border border-[#C89B3C]"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg bg-[#0A192F] text-[#D4AF37] flex items-center justify-center font-extrabold text-sm">
                {num}/6
              </div>
            )}
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-[#9A721C]">
                قسم التربوي · {EDU_RESEARCH_ACTION_COURSE_NAME} (مسار 2 / 431)
              </p>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#0A192F] leading-snug">
                {title}
              </h3>
              <p className="text-[11px] text-slate-600">{subtitle}</p>
            </div>
          </div>

          <div className="text-left space-y-0.5 border-r-2 border-slate-200 pr-3">
            <p className="text-xs font-extrabold text-[#0A192F]">{branding.teacherName}</p>
            <p className="text-[10px] text-slate-600">{branding.roleTitle}</p>
            <p className="text-[10px] font-bold text-[#9A721C]" dir="ltr">
              {branding.phones}
            </p>
          </div>
        </header>

        {children}

        <footer className="pt-3 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
          <span>{branding.footerTag}</span>
          <span className="font-bold text-[#0A192F]">
            {EDU_RESEARCH_ACTION_BOOKLET_META.edition} · لوحة {num} من 6
          </span>
        </footer>
      </div>
    </article>
  );

  const problemEssays = ERA_MODEL_ESSAYS.filter((e) => e.group === 'problem');
  const obsEssays = ERA_MODEL_ESSAYS.filter((e) => e.group === 'observation');
  const interviewEssays = ERA_MODEL_ESSAYS.filter((e) => e.group === 'interview');
  const toolsActionEssays = ERA_MODEL_ESSAYS.filter((e) => e.group === 'tools_action');

  if (activeTab === 'posters') {
    return (
      <div className="space-y-8">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            {ERA_POSTER_META.map((p) => (
              <a
                key={p.id}
                href={`#${p.id}`}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100"
              >
                {p.num}. {p.title.split('(')[0].trim()}
              </a>
            ))}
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

        {/* Poster 1: Foundations & Knowledge Levels */}
        {renderHeaderFooter(
          'era_poster_1',
          1,
          'أسس العلم والمنهج العلمي ومستويات المعرفة',
          'ملخص ص 1–5 · العلم والمنهج والبحث + صفات الباحث الجيد + المعرفة الحسية والتأملية والعلمية',
          ERA_POSTER_META[0].file,
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ERA_KNOWLEDGE_AND_CONCEPTS.map((c) => (
                <div key={c.term} className="rounded-lg border border-slate-300 bg-slate-50/70 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-[#1E3A8A]">{c.term}</h4>
                    <span className="text-[10px] font-bold text-[#9A721C]">{c.pageRef}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-800">{c.definition}</p>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-[#0A192F]/20 bg-[#F8FAFC] p-3.5 space-y-2">
              <h4 className="text-xs font-extrabold text-[#0A192F]">صفات الباحث الجيد (مهم جداً في صح/خطأ واختياري)</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-bold text-slate-800">
                <div className="rounded border border-slate-300 bg-white px-2.5 py-2 text-center">الصبر والعمل الدؤوب</div>
                <div className="rounded border border-slate-300 bg-white px-2.5 py-2 text-center">الفضول الفكري (معرفة الأسباب)</div>
                <div className="rounded border border-slate-300 bg-white px-2.5 py-2 text-center">الموضوعية والتجرد</div>
                <div className="rounded border border-slate-300 bg-white px-2.5 py-2 text-center">الأمانة العلمية والتوثيق</div>
              </div>
              <p className="text-[10px] text-amber-800 font-semibold flex items-center gap-1 pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>الفضول الفكري وحده لا يكفي؛ والحذر والشك من الصفات المطلوبة في الباحث.</span>
              </p>
            </div>
          </div>
        )}

        {/* Poster 2: Research Classifications Table */}
        {renderHeaderFooter(
          'era_poster_2',
          2,
          'تصنيفات وأنواع البحوث التربوية (جدول مقارن)',
          'ملخص ص 1–10 · المعايير السبعة لتصنيف البحوث في الامتحان',
          ERA_POSTER_META[1].file,
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-[#0A192F] text-white">
                  <th className="p-2.5 border border-[#0A192F] w-1/4">معيار التصنيف</th>
                  <th className="p-2.5 border border-[#0A192F] w-1/3">الأنواع</th>
                  <th className="p-2.5 border border-[#0A192F]">الفرق الحاسم في الامتحان</th>
                </tr>
              </thead>
              <tbody>
                {ERA_RESEARCH_CLASSIFICATIONS.map((row, idx) => (
                  <tr key={row.criterion} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="p-2.5 border border-slate-300 font-extrabold text-[#1E3A8A]">
                      {row.criterion}
                    </td>
                    <td className="p-2.5 border border-slate-300 font-bold text-slate-900">
                      {row.types}
                    </td>
                    <td className="p-2.5 border border-slate-300 text-slate-700 leading-relaxed">
                      {row.keyDistinction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Poster 3: Research Problem Essay Q&As (Q1-Q7) */}
        {renderHeaderFooter(
          'era_poster_3',
          3,
          'مشكلة البحث ومصادرها (الأسئلة المقالية النموذجية س 1–7)',
          'من المذكرة ص 11–12 · تعريفها وأهمية تحديدها ومصادر اكتشافها',
          ERA_POSTER_META[2].file,
          <div className="space-y-2.5">
            {problemEssays.map((item) => (
              <div key={item.num} className="rounded-lg border border-slate-300 p-3 bg-slate-50/50 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-[#0A192F]">
                    س {item.num}: {item.q}
                  </h4>
                  <span className="text-[10px] font-bold text-[#9A721C] shrink-0">ص {item.page}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-800">{item.a}</p>
              </div>
            ))}
          </div>
        )}

        {/* Poster 4: Observation Tool Essay Q&As (Q8-Q12) */}
        {renderHeaderFooter(
          'era_poster_4',
          4,
          'الملاحظة العلمية: الأنواع والمميزات والعيوب (س 8–12)',
          'من المذكرة ص 12–13 · المقارنات الثلاث + 6 مميزات + 7 عيوب',
          ERA_POSTER_META[3].file,
          <div className="space-y-2.5">
            {obsEssays.map((item) => (
              <div key={item.num} className="rounded-lg border border-slate-300 p-3 bg-slate-50/50 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-[#1E3A8A]">
                    س {item.num}: {item.q}
                  </h4>
                  <span className="text-[10px] font-bold text-[#9A721C] shrink-0">ص {item.page}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-800">{item.a}</p>
              </div>
            ))}
          </div>
        )}

        {/* Poster 5: Interview Tool Essay Q&As (Q13-Q22) */}
        {renderHeaderFooter(
          'era_poster_5',
          5,
          'المقابلة العلمية: الأنواع والإجراءات والمميزات والعيوب (س 13–22)',
          'من المذكرة ص 13–15 · البؤرية × الإكلينيكية · الفردية × الجماعية · الموجهة × غير الموجهة',
          ERA_POSTER_META[4].file,
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {interviewEssays.map((item) => (
              <div key={item.num} className="rounded-lg border border-slate-300 p-2.5 bg-slate-50/50 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-[11px] font-extrabold text-[#0A192F] leading-snug">
                    س {item.num}: {item.q}
                  </h4>
                  <span className="text-[9px] font-bold text-[#9A721C] shrink-0">ص {item.page}</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-800">{item.a}</p>
              </div>
            ))}
          </div>
        )}

        {/* Poster 6: Tools, Action Research & Exam Traps */}
        {renderHeaderFooter(
          'era_poster_6',
          6,
          'أدوات البحث وبحوث الفعل وفخاخ الامتحان (س 23–26)',
          'من المذكرة ص 15–16 + أهم مطبات الصح والخطأ والاختياري',
          ERA_POSTER_META[5].file,
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {toolsActionEssays.map((item) => (
                <div key={item.num} className="rounded-lg border border-[#1E3A8A]/30 p-3 bg-blue-50/40 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-[#1E3A8A] leading-snug">
                      س {item.num}: {item.q}
                    </h4>
                    <span className="text-[10px] font-bold text-[#9A721C] shrink-0">ص {item.page}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-800">{item.a}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-red-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-700" />
                <span>أهم فخاخ الامتحان والتصويبات الحاسمة</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {ERA_EXAM_TRAPS.map((t, i) => (
                  <div key={i} className="rounded-lg border border-red-200 bg-red-50/40 p-2.5 text-[11px] space-y-0.5">
                    <p className="font-extrabold text-red-900">فخ: {t.trap}</p>
                    <p className="text-slate-800 leading-relaxed">{t.fix}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===== TAB 2: ORDERED 17-PHOTO BOOKLET VIEWER =====
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `الكل (${EDU_RESEARCH_ACTION_BOOKLET_PAGES.length})` },
              { id: 'cover', label: 'الغلاف' },
              { id: 'tf', label: 'صح/خطأ (ص 1–3)' },
              { id: 'mcq', label: 'اختر (ص 4–10)' },
              { id: 'essay', label: 'مقالي نموذجي (ص 11–16)' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSectionFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                sectionFilter === f.id
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم الصفحة أو الموضوع..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPages.map((p) => {
          const rot = pageRotations[p.pageNumber] ?? p.defaultRotation;
          return (
            <div
              key={p.pageNumber}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden flex flex-col"
            >
              <div className="relative bg-slate-100 dark:bg-slate-950 h-64 flex items-center justify-center overflow-hidden">
                {brokenImages[p.pageNumber] ? (
                  <p className="text-xs text-slate-500 p-4 text-center">تعذر تحميل الصورة ({p.printedLabel})</p>
                ) : (
                  <img
                    src={p.imagePath}
                    alt={`${p.printedLabel} — ${p.topicLabel}`}
                    loading="lazy"
                    onClick={() => {
                      setLightboxZoom(1);
                      setLightboxPageNo(p.pageNumber);
                    }}
                    onError={() =>
                      setBrokenImages((prev) => ({ ...prev, [p.pageNumber]: true }))
                    }
                    style={{ transform: `rotate(${rot}deg)` }}
                    className="max-h-full max-w-full object-contain cursor-zoom-in transition-transform duration-200"
                  />
                )}
                <span className="absolute top-2.5 right-2.5 rounded-lg bg-[#0A192F]/90 text-[#D4AF37] px-2.5 py-1 text-[11px] font-bold">
                  {p.printedLabel}
                </span>
                <span className="absolute bottom-2.5 left-2.5 rounded-lg bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 px-2 py-0.5 text-[10px] font-bold">
                  {p.sectionLabel}
                </span>
              </div>

              <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                    {p.topicLabel}
                  </p>
                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    {p.questionRange}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {p.summaryNote}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxZoom(1);
                      setLightboxPageNo(p.pageNumber);
                    }}
                    className="text-[11px] font-bold text-[#1E3A8A] dark:text-[#D4AF37] hover:underline"
                  >
                    تكبير وقراءة أوضح
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="تدوير يمين"
                      onClick={() =>
                        setPageRotations((prev) => ({
                          ...prev,
                          [p.pageNumber]: stepRotation(rot, 1),
                        }))
                      }
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="تدوير يسار"
                      onClick={() =>
                        setPageRotations((prev) => ({
                          ...prev,
                          [p.pageNumber]: stepRotation(rot, -1),
                        }))
                      }
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Lightbox Modal */}
      {lightboxPage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col p-3 sm:p-5"
          onClick={() => setLightboxPageNo(null)}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-white pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="text-sm font-bold text-[#D4AF37]">
                {lightboxPage.printedLabel} — {lightboxPage.topicLabel}
              </p>
              <p className="text-[11px] text-slate-300">{lightboxPage.questionRange}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                title="تكبير"
              >
                {lightboxZoom >= 2 ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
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
                title="تدوير"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxPageNo(null)}
                className="p-2 rounded-lg bg-white/10 hover:bg-red-500/80"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-auto flex items-center justify-center relative"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxPage.imagePath}
              alt={lightboxPage.printedLabel}
              style={{
                transform: `scale(${lightboxZoom}) rotate(${
                  pageRotations[lightboxPage.pageNumber] ?? lightboxPage.defaultRotation
                }deg)`,
              }}
              className="max-h-[82vh] max-w-full object-contain transition-transform duration-200 origin-center"
            />
          </div>

          <div
            className="flex items-center justify-between pt-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={lightboxPage.pageNumber <= 0}
              onClick={() => setLightboxPageNo(Math.max(0, lightboxPage.pageNumber - 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 px-3 py-1.5 text-xs font-bold"
            >
              <ChevronRight className="w-4 h-4" />
              <span>السابقة</span>
            </button>
            <span className="text-xs text-slate-300 tabular-nums">
              {lightboxPage.pageNumber + 1} / {EDU_RESEARCH_ACTION_BOOKLET_PAGES.length}
            </span>
            <button
              type="button"
              disabled={lightboxPage.pageNumber >= EDU_RESEARCH_ACTION_BOOKLET_PAGES.length - 1}
              onClick={() =>
                setLightboxPageNo(
                  Math.min(EDU_RESEARCH_ACTION_BOOKLET_PAGES.length - 1, lightboxPage.pageNumber + 1)
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 px-3 py-1.5 text-xs font-bold"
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
