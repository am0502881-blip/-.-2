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
  BTS_AFFECTIVE_LADDER,
  BTS_BLOOM_LEVELS,
  BTS_CONCEPT_CARDS,
  BTS_KEY_TRAPS,
  BTS_KNOWLEDGE_LADDER,
  BTS_METHODS_MATRIX,
  BTS_OBJECTIVE_LEVELS,
  BTS_PROGRESSION_RULES,
  TEACHING_SKILLS_BOOKLET_META,
  TEACHING_SKILLS_BOOKLET_PAGES,
  type TeachingSkillsBookletPageEntry,
} from '../../data/teachingSkillsBookletPages';
import {
  TEACHING_SKILLS_COURSE_NAME,
  type TeachingSkillsTopicKey,
} from '../../data/teachingSkillsQuestions';
import type { DiplomaSharedContext } from './diplomaTypes';

export interface TeachingSkillsBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface TeachingSkillsInfographicContentProps {
  ctx: DiplomaSharedContext;
  branding: TeachingSkillsBranding;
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

const BODY_PRINT_FONT_STYLE: React.CSSProperties = {
  fontFamily: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
};

const BTS_POSTER_META = [
  {
    id: 'bts_poster_1',
    num: 1,
    title: 'التدريس المصغر والفرق بين التعليم والتعلم والتدريس',
    file: '01-التدريس-المصغر-والتعليم-والتعلم',
  },
  {
    id: 'bts_poster_2',
    num: 2,
    title: 'الاستراتيجية والطريقة والمدخل والأسلوب + قواعد التدرج',
    file: '02-الاستراتيجية-والطريقة-وقواعد-التدرج',
  },
  {
    id: 'bts_poster_3',
    num: 3,
    title: 'التخطيط وتحليل المحتوى + البناء المعرفي والوجداني',
    file: '03-التخطيط-ومكونات-المعرفة',
  },
  {
    id: 'bts_poster_4',
    num: 4,
    title: 'مستويات التخطيط والأهداف التربوية (الغايات · المرامي · السلوكية)',
    file: '04-مستويات-التخطيط-والأهداف',
  },
  {
    id: 'bts_poster_5',
    num: 5,
    title: 'هرم بلوم المعرفي الـ 6 وسمبسون + أهم أفخاخ ص 1–8',
    file: '05-هرم-بلوم-وأفخاخ-المهارات-الأساسية',
  },
];

export const TeachingSkillsInfographicContent: React.FC<
  TeachingSkillsInfographicContentProps
> = ({ ctx, branding, activeTab }) => {
  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [topicFilter, setTopicFilter] = useState<'all' | 'cover' | TeachingSkillsTopicKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TEACHING_SKILLS_BOOKLET_PAGES.filter((p) => {
      if (topicFilter !== 'all' && p.topicKey !== topicFilter) return false;
      if (!q) return true;
      return (
        p.printedLabel.toLowerCase().includes(q) ||
        p.topicLabel.toLowerCase().includes(q) ||
        p.questionRange.toLowerCase().includes(q) ||
        p.summaryNote.toLowerCase().includes(q)
      );
    });
  }, [topicFilter, searchQuery]);

  const lightboxPage: TeachingSkillsBookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : TEACHING_SKILLS_BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  const getPageRotation = (entry: TeachingSkillsBookletPageEntry): 0 | 90 | 180 | 270 =>
    pageRotations[entry.pageNumber] ?? entry.defaultRotation;

  const rotateSinglePage = (entry: TeachingSkillsBookletPageEntry, dir: 1 | -1) => {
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
        setLightboxPageNo((prev) => (prev === null ? null : Math.min(8, prev + 1)));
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
    ctx.notify('info', `جاري تجهيز ملف PDF للوحات ${TEACHING_SKILLS_COURSE_NAME} (5 لوحات)...`);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      let added = 0;

      for (const meta of BTS_POSTER_META) {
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
      pdf.save('إنفوجرافيك-المهارات-الأساسية-في-التدريس-منسق-Word.pdf');
      ctx.notify('success', `تم تحميل ملف PDF موحّد يضم ${added} لوحات جاهزة للطباعة والمشاركة!`);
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
          لوحة {num} / {BTS_POSTER_META.length} — {title}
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
              <p style={BODY_PRINT_FONT_STYLE} className="text-[11px] sm:text-xs text-slate-200 leading-tight font-medium">
                {branding.roleTitle}
              </p>
            </div>
          </div>

          <div className="text-left shrink-0 space-y-0.5">
            <p
              style={BODY_PRINT_FONT_STYLE}
              className="text-xs font-bold text-[#D4AF37] tabular-nums"
              dir="ltr"
            >
              {branding.phones}
            </p>
            <p style={BODY_PRINT_FONT_STYLE} className="text-[10px] text-slate-300 tabular-nums font-medium">
              {TEACHING_SKILLS_COURSE_NAME} · لوحة {num} من {BTS_POSTER_META.length}
            </p>
          </div>
        </div>

        <div className="px-6 sm:px-8 py-6 space-y-5 bg-white">
          <div className="border-r-4 border-[#C89B3C] pr-4 pb-3 border-b border-slate-200 flex flex-wrap items-end justify-between gap-2">
            <div className="space-y-1">
              <span className="inline-block text-[11px] font-bold text-[#9A721C]">
                ملخص أكاديمي منسّق (مسار 2 / 431)
              </span>
              <h3
                style={PRINT_HEADING_STYLE}
                className="text-xl sm:text-2xl font-extrabold text-[#0A192F] leading-snug"
              >
                {title}
              </h3>
              <p style={BODY_PRINT_FONT_STYLE} className="text-xs sm:text-sm font-medium text-slate-600">
                {subtitle}
              </p>
            </div>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A192F] text-[#D4AF37] text-xs font-bold tabular-nums shrink-0">
              {String(num).padStart(2, '0')}
            </span>
          </div>

          <div style={BODY_PRINT_FONT_STYLE} className="space-y-4">
            {children}
          </div>
        </div>

        <div
          style={BODY_PRINT_FONT_STYLE}
          className="bg-slate-50 text-[#0A192F] px-6 py-3 border-t-2 border-[#0A192F]/15 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <span className="text-slate-700 font-semibold">
            سلسلة الملخصات المطبوعة المنسّقة — {TEACHING_SKILLS_COURSE_NAME} (مسار 2 / 431)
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
              5 لوحات إنفوجرافيك منظّمة بخط كمبيوتر واضح (تنسيق Word / طباعة)
            </strong>{' '}
            تغطي كل الـ 100 سؤال في مقرر {TEACHING_SKILLS_COURSE_NAME} (ص 1–8) ومختومة باسمك وشعارك.
          </div>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleDownloadAllPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#D4AF37] text-[#0A192F] px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'جاري بناء الـ PDF...' : 'تحميل الـ 5 لوحات PDF واحد'}</span>
          </button>
        </div>

        {/* Poster 1: Microteaching & Core Concepts */}
        {renderPosterShell(
          BTS_POSTER_META[0].id,
          1,
          BTS_POSTER_META[0].title,
          BTS_POSTER_META[0].file,
          'الصفحتان 1 و 2 · س 1 ← س 15 · احفظ الكلمة المفتاحية لكل تعريف!',
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {BTS_CONCEPT_CARDS.map((card, idx) => (
              <div
                key={card.termAr}
                className={`rounded-xl border-2 border-[#0A192F]/20 bg-white/80 p-3.5 space-y-1.5 ${
                  idx === 0 ? 'md:col-span-2 bg-[#FEF3C7]/60 border-[#C89B3C]' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#0A192F]">
                    {card.termAr}{' '}
                    <span className="text-xs font-normal text-slate-600" dir="ltr">
                      ({card.termEn})
                    </span>
                  </p>
                  <span className="text-[11px] font-bold text-[#0A192F] bg-[#D4AF37]/30 px-2 py-0.5 rounded">
                    {card.keyword}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{card.definition}</p>
                <p className="text-[10px] font-bold text-slate-500">{card.ref}</p>
              </div>
            ))}
          </div>
        )}

        {/* Poster 2: Strategy vs Method vs Approach vs Technique + Progression Rules */}
        {renderPosterShell(
          BTS_POSTER_META[1].id,
          2,
          BTS_POSTER_META[1].title,
          BTS_POSTER_META[1].file,
          'الصفحتان 2 و 3 · س 16 ← س 34 · أكثر مقارنات البابل شيت تكراراً!',
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border-2 border-[#0A192F]/25 bg-white/85">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-[#0A192F] text-[#D4AF37]">
                    <th className="py-2.5 px-3 font-bold">المصطلح</th>
                    <th className="py-2.5 px-3 font-bold">الكلمة المفتاحية</th>
                    <th className="py-2.5 px-3 font-bold">الوصف حسب المذكرة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A192F]/10">
                  {BTS_METHODS_MATRIX.map((row) => (
                    <tr key={row.concept}>
                      <td className="py-2.5 px-3 font-bold text-[#0A192F] whitespace-nowrap">
                        {row.concept}
                        <span className="block text-[10px] font-normal text-slate-500" dir="ltr">
                          {row.en}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#9A721C]">{row.coreCue}</td>
                      <td className="py-2.5 px-3 text-slate-700">{row.scope}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border-2 border-dashed border-[#0A192F]/35 bg-[#EFF6FF]/80 p-3.5 space-y-2">
              <p className="text-xs font-bold text-[#0A192F]">
                قواعد التدرج التي تُراعى في طريقة التدريس (ص 3 · س 22–29) + أسس اختيارها:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {BTS_PROGRESSION_RULES.map((rule) => (
                  <div
                    key={rule.fromTo}
                    className="rounded-lg border border-emerald-600/30 bg-white/90 p-2.5 text-xs space-y-0.5"
                  >
                    <p className="font-bold text-[#0A192F]">
                      {rule.verdict} {rule.fromTo}
                    </p>
                    <p className="text-[11px] text-slate-600">{rule.note}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] font-semibold text-slate-700 pt-1">
                أسس اختيار الطريقة (س 18–21): الارتباط بالهدف + مناسبة طبيعة المادة وخصائصها + الاقتصاد في الوقت والجهد.
              </p>
            </div>
          </div>
        )}

        {/* Poster 3: Planning + Knowledge & Affective Ladders */}
        {renderPosterShell(
          BTS_POSTER_META[2].id,
          3,
          BTS_POSTER_META[2].title,
          BTS_POSTER_META[2].file,
          'الصفحتان 4 و 5 · س 35 ← س 63 · مهارات التخطيط الـ 3 وهرم المعرفة والقيم!',
          <div className="space-y-4">
            <div className="rounded-xl border-2 border-[#C89B3C]/60 bg-[#FEF3C7]/60 p-3.5 space-y-2">
              <p className="text-xs font-bold text-[#0A192F]">
                مهارات التخطيط الثلاث الأساسية (س 44–48) — وأهم تنبيه مراجعة في س 42:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-white/90 border border-[#0A192F]/15 p-2.5">
                  <p className="font-bold text-[#0A192F]">1) تحليل المحتوى (الأولى!)</p>
                  <p className="text-[11px] text-slate-600">قراءة واعية مدققة متفحصة لاستخلاص جوانب التعلم.</p>
                </div>
                <div className="rounded-lg bg-white/90 border border-[#0A192F]/15 p-2.5">
                  <p className="font-bold text-[#0A192F]">2) تحديد خصائص المتعلمين</p>
                  <p className="text-[11px] text-slate-600">مناسبة الخطة لمستوى وقدرات التلاميذ.</p>
                </div>
                <div className="rounded-lg bg-white/90 border border-[#0A192F]/15 p-2.5">
                  <p className="font-bold text-[#0A192F]">3) صياغة الأهداف الإجرائية</p>
                  <p className="text-[11px] text-slate-600">وتحديد الوسائل والأنشطة — التخطيط سجل لنشاط «المعلم» (س 42).</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl border-2 border-[#0A192F]/20 bg-white/85 p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#0A192F] border-b border-[#0A192F]/15 pb-1">
                  البناء المعرفي (ص 5 · س 49–57)
                </p>
                {BTS_KNOWLEDGE_LADDER.map((item) => (
                  <div key={item.level} className="text-xs flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#0A192F]">{item.level}: </span>
                      <span className="text-slate-700">{item.cue}</span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 shrink-0">{item.ref}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border-2 border-[#0A192F]/20 bg-white/85 p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#0A192F] border-b border-[#0A192F]/15 pb-1">
                  الجانب الوجداني (ص 5 · س 58–63)
                </p>
                {BTS_AFFECTIVE_LADDER.map((item) => (
                  <div
                    key={item.level}
                    className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs flex items-start justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-[#9A721C]">{item.level}: </span>
                      <span className="text-slate-700">{item.cue}</span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 shrink-0">{item.ref}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Poster 4: Planning Levels & Educational Objectives */}
        {renderPosterShell(
          BTS_POSTER_META[3].id,
          4,
          BTS_POSTER_META[3].title,
          BTS_POSTER_META[3].file,
          'الصفحتان 6 و 7 · س 64 ← س 82 · لا تخلط بين المستويات والمجالات!',
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border-2 border-[#0A192F]/20 bg-white/85 p-3.5 space-y-1">
                <p className="font-bold text-[#0A192F]">الوسائل التعليمية (س 64–65)</p>
                <p className="text-slate-700">أجهزة وأدوات ومواد تعليمية داخل الفصل أو خارجه لنقل خبرات محددة.</p>
              </div>
              <div className="rounded-xl border-2 border-[#0A192F]/20 bg-white/85 p-3.5 space-y-1">
                <p className="font-bold text-[#0A192F]">الأنشطة التعليمية (س 66)</p>
                <p className="text-slate-700">مهام يكلف بها المعلم التلاميذ وتعتمد على إيجابية المتعلم.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border-2 border-emerald-600/30 bg-[#ECFDF5]/80 p-3.5 space-y-1">
                <p className="font-bold text-[#0A192F]">مستويات التخطيط = 4 (س 67–68)</p>
                <p className="font-bold text-emerald-800">سنوية · فصلية · شهرية · يومية</p>
              </div>
              <div className="rounded-xl border-2 border-sky-600/30 bg-[#EFF6FF]/80 p-3.5 space-y-1">
                <p className="font-bold text-[#0A192F]">شروط التخطيط الجيد = 4 (س 69)</p>
                <p className="font-bold text-sky-900">الوضوح · قابلية التنفيذ · الشمول · المرونة</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {BTS_OBJECTIVE_LEVELS.map((lvl, idx) => (
                <div
                  key={lvl.name}
                  className="rounded-xl border-2 border-[#0A192F]/25 bg-white/90 p-3.5 space-y-1"
                >
                  <p className="text-sm font-bold text-[#0A192F]">
                    {idx + 1}) {lvl.name}{' '}
                    <span className="text-[11px] font-normal text-slate-500" dir="ltr">
                      ({lvl.en})
                    </span>
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">{lvl.desc}</p>
                  <p className="text-[10px] font-bold text-[#9A721C]">{lvl.ref}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Poster 5: Bloom 6 Levels, Simpson vs Bloom & Traps */}
        {renderPosterShell(
          BTS_POSTER_META[4].id,
          5,
          BTS_POSTER_META[4].title,
          BTS_POSTER_META[4].file,
          'الصفحتان 7 و 8 · س 83 ← س 100 · ورقة ليلة الامتحان!',
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {BTS_BLOOM_LEVELS.map((b) => (
                <div
                  key={b.rank}
                  className="rounded-xl border-2 border-[#0A192F]/20 bg-white/90 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0A192F]">
                      {b.rank}. {b.name}
                    </span>
                    <span className="text-[10px] font-bold text-[#0A192F] bg-[#D4AF37]/30 px-2 py-0.5 rounded">
                      {b.exampleVerb}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">{b.bookletExample}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border-2 border-rose-600/40 bg-rose-50/80 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>أهم أفخاخ المذكرة وتصحيحات المراجعة (احفظها قبل الدخول!):</span>
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {BTS_KEY_TRAPS.map((t) => (
                  <div
                    key={t.badge}
                    className="rounded-lg bg-white/95 border border-rose-200 p-3 text-xs space-y-1"
                  >
                    <p className="text-[10px] font-bold text-rose-700">{t.badge}</p>
                    <p className="font-semibold text-[#0A192F]">{t.statement}</p>
                    <p className="font-bold text-emerald-700">{t.answer}</p>
                    <p className="text-[11px] text-slate-600">{t.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // TAB 2: Ordered 9 Original Photos (Cover + Pages 1–8, ALL upright!)
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0A192F] dark:text-white">
              {TEACHING_SKILLS_BOOKLET_META.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {TEACHING_SKILLS_BOOKLET_META.subtitle} — مرتّبة بالكامل: الغلاف ثم ص 1 إلى ص 8 (9 صور معدولة رأسياً).
            </p>
          </div>
          <div className="relative min-w-[200px]">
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
              ['all', 'الكل (9)'],
              ['cover', 'الغلاف'],
              ['microteaching', 'التدريس المصغر'],
              ['concepts', 'التعليم والتعلم'],
              ['methods', 'الطرق والتدرج'],
              ['planning', 'التخطيط'],
              ['knowledge', 'المعرفة والقيم'],
              ['objectives', 'الأهداف وبلوم'],
            ] as Array<['all' | 'cover' | TeachingSkillsTopicKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTopicFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                topicFilter === key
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPages.map((entry) => {
          const rot = getPageRotation(entry);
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
                className="relative aspect-[3/4] w-full bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden group"
                title={`تكبير ${entry.printedLabel}`}
              >
                {isBroken ? (
                  <p className="text-xs text-slate-500 p-4 text-center">تعذر تحميل الصورة</p>
                ) : (
                  <img
                    src={entry.imagePath}
                    alt={`${TEACHING_SKILLS_COURSE_NAME} — ${entry.printedLabel}`}
                    loading="lazy"
                    style={{ transform: `rotate(${rot}deg)` }}
                    onError={() =>
                      setBrokenImages((prev) => ({ ...prev, [entry.pageNumber]: true }))
                    }
                    className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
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
                {TEACHING_SKILLS_COURSE_NAME} — {lightboxPage.printedLabel} ({lightboxPage.questionRange})
              </p>
              <p className="text-[11px] text-slate-300">{lightboxPage.topicLabel}</p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 2 ? 1.5 : z === 1.5 ? 1 : 1))}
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
            <img
              src={lightboxPage.imagePath}
              alt={`${TEACHING_SKILLS_COURSE_NAME} — ${lightboxPage.printedLabel}`}
              style={{
                transform: `rotate(${getPageRotation(lightboxPage)}deg) scale(${lightboxZoom})`,
              }}
              className="max-h-[80vh] max-w-full object-contain transition-transform duration-200 rounded-lg bg-white"
            />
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
              {lightboxPage.pageNumber + 1} / {TEACHING_SKILLS_BOOKLET_PAGES.length}
            </span>
            <button
              type="button"
              disabled={lightboxPage.pageNumber >= 8}
              onClick={() => {
                setLightboxZoom(1);
                setLightboxPageNo((prev) => (prev === null ? null : Math.min(8, prev + 1)));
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
