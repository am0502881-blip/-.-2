import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  NotebookPen,
  Printer,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  LEARNING_TECH_APPS_QUESTIONS,
  LEARNING_TECH_COURSE_ID,
  LEARNING_TECH_EXAM_COUNT,
  LEARNING_TECH_FILL_BLANK_COUNT,
  LEARNING_TECH_MCQ_COUNT,
  LEARNING_TECH_RESULTS_COUNT,
  LEARNING_TECH_TF_COUNT,
  LEARNING_TECH_WHY_COUNT,
  type LearningTechTopicKey,
} from '../../data/learningTechAppsQuestions';
import {
  BOOKLET_PAGES,
  BOOKLET_SECTIONS,
  INFOGRAPHIC_ADDIE_STEPS,
  INFOGRAPHIC_COMPUTER_APPROACHES,
  INFOGRAPHIC_EXAM_TRAPS,
  INFOGRAPHIC_GLOBAL_TRENDS_2023,
  INFOGRAPHIC_KEY_NUMBERS,
  INFOGRAPHIC_MOODLE_ROLES,
  INFOGRAPHIC_PLATFORMS_COMPARISON,
  INFOGRAPHIC_TYPES_MATRIX,
  LEARNING_TECH_BOOKLET_META,
  LEARNING_TECH_BOOKLET_PDF_PATH,
  type BookletPageEntry,
  type BookletSectionId,
} from '../../data/learningTechBookletPages';
import {
  TEACHING_SKILLS_COURSE_ID,
  TEACHING_SKILLS_COURSE_NAME,
  TEACHING_SKILLS_EXAM_COUNT,
  TEACHING_SKILLS_QUESTIONS,
} from '../../data/teachingSkillsQuestions';
import { TeachingSkillsInfographicContent } from './TeachingSkillsInfographicContent';
import {
  ACTION_RESEARCH_COURSE_ID,
  ACTION_RESEARCH_COURSE_NAME,
  ACTION_RESEARCH_EXAM_COUNT,
  ACTION_RESEARCH_QUESTIONS,
} from '../../data/actionResearchQuestions';
import { ActionResearchInfographicContent } from './ActionResearchInfographicContent';
import {
  INCLUSIVE_DESIGN_COURSE_ID,
  INCLUSIVE_DESIGN_COURSE_NAME,
  INCLUSIVE_DESIGN_EXAM_COUNT,
  INCLUSIVE_DESIGN_QUESTIONS,
} from '../../data/inclusiveDesignQuestions';
import { InclusiveDesignInfographicContent } from './InclusiveDesignInfographicContent';
import {
  EDU_RESEARCH_ACTION_COURSE_ID,
  EDU_RESEARCH_ACTION_COURSE_NAME,
  EDU_RESEARCH_ACTION_EXAM_COUNT,
  EDU_RESEARCH_ACTION_QUESTIONS,
} from '../../data/eduResearchActionQuestions';
import { EduResearchActionInfographicContent } from './EduResearchActionInfographicContent';
import {
  EDU_THOUGHT_APPS_COURSE_ID,
  EDU_THOUGHT_APPS_COURSE_NAME,
  EDU_THOUGHT_APPS_EXAM_COUNT,
  EDU_THOUGHT_APPS_QUESTIONS,
} from '../../data/eduThoughtAppsQuestions';
import { EduThoughtAppsInfographicContent } from './EduThoughtAppsInfographicContent';
import {
  SUBJECT_KNOWLEDGE_COURSE_ID,
  SUBJECT_KNOWLEDGE_COURSE_NAME,
  SUBJECT_KNOWLEDGE_EXAM_COUNT,
  SUBJECT_KNOWLEDGE_QUESTIONS,
} from '../../data/subjectKnowledgeQuestions';
import { SubjectKnowledgeInfographicContent } from './SubjectKnowledgeInfographicContent';
import {
  TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
  TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
  TEACHING_SUBJECT_KNOWLEDGE_1_EXAM_COUNT,
  TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS,
} from '../../data/teachingSubjectKnowledge1Questions';
import { TeachingSubjectKnowledge1InfographicContent } from './TeachingSubjectKnowledge1InfographicContent';
import {
  SOCIAL_PSYCHOLOGY_COURSE_ID,
  SOCIAL_PSYCHOLOGY_COURSE_NAME,
  SOCIAL_PSYCHOLOGY_EXAM_COUNT,
  SOCIAL_PSYCHOLOGY_QUESTIONS,
} from '../../data/socialPsychologyQuestions';
import { SocialPsychologyInfographicContent } from './SocialPsychologyInfographicContent';
import {
  ACTION_RESEARCH_CURR_COURSE_ID,
  ACTION_RESEARCH_CURR_COURSE_NAME,
  ACTION_RESEARCH_CURR_EXAM_COUNT,
  ACTION_RESEARCH_CURR_QUESTIONS,
} from '../../data/actionResearchCurrQuestions';
import { ActionResearchCurrInfographicContent } from './ActionResearchCurrInfographicContent';
import {
  ASSESSMENT_LEARNING_1_COURSE_ID,
  ASSESSMENT_LEARNING_1_COURSE_NAME,
  ASSESSMENT_LEARNING_1_EXAM_COUNT,
  ASSESSMENT_LEARNING_1_QUESTIONS,
} from '../../data/assessmentLearning1Questions';
import { AssessmentLearning1InfographicContent } from './AssessmentLearning1InfographicContent';
import type { DiplomaSharedContext } from './diplomaTypes';

type ViewTab = 'posters' | 'reference_pages';

interface PosterBranding {
  teacherName: string;
  roleTitle: string;
  phones: string;
  footerTag: string;
  logoDataUrl: string;
}

interface LearningTechBookletAndInfographicViewProps {
  ctx: DiplomaSharedContext;
  initialTab?: ViewTab;
  selectedCourseId?: string;
  onSelectCourseId?: (courseId: string) => void;
}

const BRANDING_STORAGE_KEY = 'mr_aboo_infographic_branding_v1';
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

const BODY_PRINT_FONT_STYLE: React.CSSProperties = {
  fontFamily: '"Cairo", "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif',
};

export const LearningTechBookletAndInfographicView: React.FC<
  LearningTechBookletAndInfographicViewProps
> = ({ ctx, initialTab = 'posters', selectedCourseId, onSelectCourseId }) => {
  const [localCourseId, setLocalCourseId] = useState<string>(
    selectedCourseId || LEARNING_TECH_COURSE_ID
  );
  useEffect(() => {
    if (selectedCourseId) setLocalCourseId(selectedCourseId);
  }, [selectedCourseId]);
  const activeCourseId = selectedCourseId || localCourseId;
  const setActiveCourseId = (id: string) => {
    setLocalCourseId(id);
    onSelectCourseId?.(id);
  };
  const isBts = activeCourseId === TEACHING_SKILLS_COURSE_ID;
  const isAr = activeCourseId === ACTION_RESEARCH_COURSE_ID;
  const isIid = activeCourseId === INCLUSIVE_DESIGN_COURSE_ID;
  const isEra = activeCourseId === EDU_RESEARCH_ACTION_COURSE_ID;
  const isEta = activeCourseId === EDU_THOUGHT_APPS_COURSE_ID;
  const isSks = activeCourseId === SUBJECT_KNOWLEDGE_COURSE_ID;
  const isTsk1 = activeCourseId === TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID;
  const isSoc = activeCourseId === SOCIAL_PSYCHOLOGY_COURSE_ID;
  const isArc = activeCourseId === ACTION_RESEARCH_CURR_COURSE_ID;
  const isAl1 = activeCourseId === ASSESSMENT_LEARNING_1_COURSE_ID;
  const isLta = !isBts && !isAr && !isIid && !isEra && !isEta && !isSks && !isTsk1 && !isSoc && !isArc && !isAl1;

  const [activeTab, setActiveTab] = useState<ViewTab>(initialTab);
  const [editingBranding, setEditingBranding] = useState(false);
  const [exportingPosterId, setExportingPosterId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const defaultTeacherName = ctx.platformSettings?.teacherName || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜';
  const defaultPhones =
    ctx.platformSettings?.phones && ctx.platformSettings.phones.length > 0
      ? ctx.platformSettings.phones.join(' · ')
      : '01069128848 · 01120296310';

  const [branding, setBranding] = useState<PosterBranding>(() => {
    try {
      const raw = localStorage.getItem(BRANDING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PosterBranding>;
        return {
          teacherName: parsed.teacherName || defaultTeacherName,
          roleTitle: parsed.roleTitle || 'معلم وزميل بالدبلومة التربوية',
          phones: parsed.phones || defaultPhones,
          footerTag: (parsed.footerTag || 'سلسلة الملخصات المطبوعة المنسّقة — تطبيقات تكنولوجيا التعلم').replace('بخط اليد', 'بخط كمبيوتر منسّق').replace('خط اليد', 'الطباعة المنسّقة'),
          logoDataUrl: parsed.logoDataUrl || '/icon.svg',
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      teacherName: defaultTeacherName,
      roleTitle: 'معلم وزميل بالدبلومة التربوية',
      phones: defaultPhones,
      footerTag: 'سلسلة الملخصات المطبوعة المنسّقة — تطبيقات تكنولوجيا التعلم',
      logoDataUrl: '/icon.svg',
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(branding));
    } catch {
      // ignore quota errors
    }
  }, [branding]);

  const posterRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Ordered 52-page original reference tab state
  const [sectionFilter, setSectionFilter] = useState<'all' | BookletSectionId>('all');
  const [topicFilter, setTopicFilter] = useState<'all' | LearningTechTopicKey | 'mixed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [jumpPageInput, setJumpPageInput] = useState('');
  const [globalRotation, setGlobalRotation] = useState<0 | 90 | 180 | 270>(90);
  const [pageRotations, setPageRotations] = useState<Record<number, 0 | 90 | 180 | 270>>({});
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [lightboxPageNo, setLightboxPageNo] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const sectionById = useMemo(
    () => new Map(BOOKLET_SECTIONS.map((s) => [s.id, s])),
    []
  );

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return BOOKLET_PAGES.filter((p) => {
      if (sectionFilter !== 'all' && p.sectionId !== sectionFilter) return false;
      if (topicFilter !== 'all' && p.topicKey !== topicFilter) return false;
      if (!q) return true;
      return (
        String(p.pageNumber).includes(q) ||
        p.topicLabel.toLowerCase().includes(q) ||
        p.questionRange.toLowerCase().includes(q) ||
        p.summaryNote.toLowerCase().includes(q)
      );
    });
  }, [sectionFilter, topicFilter, searchQuery]);

  const lightboxPage: BookletPageEntry | null = useMemo(
    () =>
      lightboxPageNo === null
        ? null
        : BOOKLET_PAGES.find((p) => p.pageNumber === lightboxPageNo) || null,
    [lightboxPageNo]
  );

  const getPageRotation = (pageNumber: number): 0 | 90 | 180 | 270 =>
    pageRotations[pageNumber] ?? globalRotation;

  const rotateSinglePage = (pageNumber: number, dir: 1 | -1) => {
    setPageRotations((prev) => ({
      ...prev,
      [pageNumber]: stepRotation(prev[pageNumber] ?? globalRotation, dir),
    }));
  };

  const openPage = (pageNumber: number) => {
    setLightboxZoom(1);
    setLightboxPageNo(Math.max(1, Math.min(BOOKLET_PAGES.length, pageNumber)));
  };

  useEffect(() => {
    if (lightboxPageNo === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPageNo(null);
      else if (e.key === 'ArrowLeft') {
        setLightboxZoom(1);
        setLightboxPageNo((prev) => (prev === null ? null : Math.min(BOOKLET_PAGES.length, prev + 1)));
      } else if (e.key === 'ArrowRight') {
        setLightboxZoom(1);
        setLightboxPageNo((prev) => (prev === null ? null : Math.max(1, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPageNo]);

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      ctx.notify('error', 'اختر ملف صورة صالحاً للشعار (PNG أو JPG أو WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBranding((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
        ctx.notify('success', 'تم تحديث شعارك على جميع لوحات الإنفوجرافيك فوراً!');
      }
    };
    reader.readAsDataURL(file);
  };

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
      ctx.notify('error', 'تعذر تصدير الصورة الآن — جرّب زر الطباعة أو أعد المحاولة.');
    } finally {
      setExportingPosterId(null);
    }
  };

  const POSTER_META_LIST = [
    { id: 'poster_1', num: 1, title: 'الواقع المعزز (AR) والتوجهات العالمية 2023', file: '01-الواقع-المعزز-والميتافيرس' },
    { id: 'poster_2', num: 2, title: 'الإنفوجرافيك التعليمي (الثابت · المتحرك · التفاعلي)', file: '02-الإنفوجرافيك-التعليمي' },
    { id: 'poster_3', num: 3, title: 'المنصات التعليمية ونظام Moodle', file: '03-المنصات-وموودل' },
    { id: 'poster_4', num: 4, title: 'الأدوار السبعة لمستخدمي نظام Moodle', file: '04-أدوار-مستخدمي-موودل' },
    { id: 'poster_5', num: 5, title: 'الذكاء الاصطناعي في التعليم (AI)', file: '05-الذكاء-الاصطناعي' },
    { id: 'poster_6', num: 6, title: 'نموذج ADDIE ومداخل الكمبيوتر الـ 3 (ص 49)', file: '06-نموذج-ADDIE-ومداخل-الحاسب' },
    { id: 'poster_7', num: 7, title: 'ورقة القواعد الذهبية وأهم أفخاخ الامتحان و«ما عدا»', file: '07-أفخاخ-الامتحان-والقواعد-الذهبية' },
  ];

  const handleDownloadAllPdf = async () => {
    setExportingPdf(true);
    ctx.notify('info', 'جاري تجهيز ملف PDF عالي الدقة يحتوي كل الـ 7 لوحات بخط كمبيوتر واضح...');
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      let added = 0;

      for (const meta of POSTER_META_LIST) {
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
      pdf.save('إنفوجرافيك-تطبيقات-تكنولوجيا-التعلم-منسق-Word.pdf');
      ctx.notify('success', `تم تحميل ملف PDF موحّد يضم ${added} لوحات جاهزة للطباعة والمشاركة!`);
    } catch {
      ctx.notify('error', 'تعذر إنشاء ملف PDF الكامل — يمكنك تحميل كل لوحة كصورة PNG منفردة أو استخدام الطباعة.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleOpenExams = () => {
    if (isBts) {
      if (ctx.onOpenTeachingSkillsExams) {
        ctx.onOpenTeachingSkillsExams();
      } else {
        ctx.launchScopedExam({
          courseId: TEACHING_SKILLS_COURSE_ID,
          courseName: TEACHING_SKILLS_COURSE_NAME,
        });
      }
      return;
    }
    if (isAr) {
      if (ctx.onOpenActionResearchExams) {
        ctx.onOpenActionResearchExams();
      } else {
        ctx.launchScopedExam({
          courseId: ACTION_RESEARCH_COURSE_ID,
          courseName: ACTION_RESEARCH_COURSE_NAME,
        });
      }
      return;
    }
    if (isIid) {
      if (ctx.onOpenInclusiveDesignExams) {
        ctx.onOpenInclusiveDesignExams();
      } else {
        ctx.launchScopedExam({
          courseId: INCLUSIVE_DESIGN_COURSE_ID,
          courseName: INCLUSIVE_DESIGN_COURSE_NAME,
        });
      }
      return;
    }
    if (isEra) {
      if (ctx.onOpenEduResearchActionExams) {
        ctx.onOpenEduResearchActionExams();
      } else {
        ctx.launchScopedExam({
          courseId: EDU_RESEARCH_ACTION_COURSE_ID,
          courseName: EDU_RESEARCH_ACTION_COURSE_NAME,
        });
      }
      return;
    }
    if (isEta) {
      if (ctx.onOpenEduThoughtAppsExams) {
        ctx.onOpenEduThoughtAppsExams();
      } else {
        ctx.launchScopedExam({
          courseId: EDU_THOUGHT_APPS_COURSE_ID,
          courseName: EDU_THOUGHT_APPS_COURSE_NAME,
        });
      }
      return;
    }
    if (isSks) {
      if (ctx.onOpenSubjectKnowledgeExams) {
        ctx.onOpenSubjectKnowledgeExams();
      } else {
        ctx.launchScopedExam({
          courseId: SUBJECT_KNOWLEDGE_COURSE_ID,
          courseName: SUBJECT_KNOWLEDGE_COURSE_NAME,
        });
      }
      return;
    }
    if (isTsk1) {
      if (ctx.onOpenTeachingSubjectKnowledge1Exams) {
        ctx.onOpenTeachingSubjectKnowledge1Exams();
      } else {
        ctx.launchScopedExam({
          courseId: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
          courseName: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
        });
      }
      return;
    }
    if (isSoc) {
      if (ctx.onOpenSocialPsychologyExams) {
        ctx.onOpenSocialPsychologyExams();
      } else {
        ctx.launchScopedExam({
          courseId: SOCIAL_PSYCHOLOGY_COURSE_ID,
          courseName: SOCIAL_PSYCHOLOGY_COURSE_NAME,
        });
      }
      return;
    }
    if (isArc) {
      if (ctx.onOpenActionResearchCurrExams) {
        ctx.onOpenActionResearchCurrExams();
      } else {
        ctx.launchScopedExam({
          courseId: ACTION_RESEARCH_CURR_COURSE_ID,
          courseName: ACTION_RESEARCH_CURR_COURSE_NAME,
        });
      }
      return;
    }
    if (isAl1) {
      if (ctx.onOpenAssessmentLearning1Exams) {
        ctx.onOpenAssessmentLearning1Exams();
      } else {
        ctx.launchScopedExam({
          courseId: ASSESSMENT_LEARNING_1_COURSE_ID,
          courseName: ASSESSMENT_LEARNING_1_COURSE_NAME,
        });
      }
      return;
    }
    if (ctx.onOpenLearningTechExams) {
      ctx.onOpenLearningTechExams();
    } else {
      ctx.launchScopedExam({
        courseId: LEARNING_TECH_COURSE_ID,
        courseName: 'تطبيقات تكنولوجيا التعلم',
      });
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(jumpPageInput.trim(), 10);
    if (!Number.isFinite(num) || num < 1 || num > BOOKLET_PAGES.length) {
      ctx.notify('info', `أدخل رقم صفحة بين 1 و ${BOOKLET_PAGES.length}.`);
      return;
    }
    setActiveTab('reference_pages');
    openPage(num);
  };

  // Shared branded handwritten notebook header/footer rendered INSIDE every exported PNG/PDF sheet
  const renderPosterShell = (
    posterId: string,
    num: number,
    title: string,
    fileSlug: string,
    subtitle: string,
    children: React.ReactNode
  ) => (
    <div key={posterId} className="space-y-2">
      {/* External Export Bar (not captured inside PNG) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 no-print">
        <p className="text-xs sm:text-sm font-bold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
          لوحة {num} / {POSTER_META_LIST.length} — {title}
        </p>
        <button
          type="button"
          disabled={exportingPosterId === posterId || exportingPdf}
          onClick={() => void handleDownloadPosterPng(posterId, fileSlug)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] hover:opacity-95 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-50 transition-opacity"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exportingPosterId === posterId ? 'جاري التصدير...' : 'تحميل كصورة PNG'}</span>
        </button>
      </div>

      {/* Capture Canvas: Clean Computer / Word Academic Document Sheet */}
      <div
        ref={(el) => {
          posterRefs.current[posterId] = el;
        }}
        dir="rtl"
        style={PRINT_SHEET_STYLE}
        className="relative rounded-2xl border-2 border-[#0A192F] text-[#0A192F] shadow-sm overflow-hidden"
      >
        {/* Top Navy & Gold Branded Ribbon */}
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
              <p
                style={BODY_PRINT_FONT_STYLE}
                className="text-[11px] sm:text-xs text-slate-200 leading-tight font-medium"
              >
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
              تطبيقات تكنولوجيا التعلم · لوحة {num} من {POSTER_META_LIST.length}
            </p>
          </div>
        </div>

        {/* Crisp Document Body */}
        <div className="px-6 sm:px-8 py-6 space-y-5 bg-white">
          <div className="border-r-4 border-[#C89B3C] pr-4 pb-3 border-b border-slate-200 flex flex-wrap items-end justify-between gap-2">
            <div className="space-y-1">
              <span className="inline-block text-[11px] font-bold text-[#9A721C]">
                ملخص أكاديمي منسّق (تنسيق Word / طباعة)
              </span>
              <h3
                style={PRINT_HEADING_STYLE}
                className="text-xl sm:text-2xl font-extrabold text-[#0A192F] leading-snug"
              >
                {title}
              </h3>
              <p
                style={BODY_PRINT_FONT_STYLE}
                className="text-xs sm:text-sm font-medium text-slate-600"
              >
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

        {/* Bottom Branded Signature Footer */}
        <div
          style={BODY_PRINT_FONT_STYLE}
          className="bg-slate-50 text-[#0A192F] px-6 py-3 border-t-2 border-[#0A192F]/15 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <span className="text-slate-700 font-semibold">{branding.footerTag}</span>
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

  return (
    <div dir="rtl" className="space-y-6">
      {/* Main Studio Header */}
      <section className="rounded-2xl border border-[#C89B3C]/60 bg-[#0A192F] text-white p-5 sm:p-6 space-y-4">
        {/* Course Switcher Bar */}
        <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-white/10 no-print">
          <span className="text-[11px] font-bold text-slate-300 ml-1">اختر المقرر:</span>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(LEARNING_TECH_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isLta
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            تطبيقات تكنولوجيا التعلم ({LEARNING_TECH_APPS_QUESTIONS.length} سؤال · 52 ص)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(TEACHING_SKILLS_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isBts
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {TEACHING_SKILLS_COURSE_NAME} ({TEACHING_SKILLS_QUESTIONS.length} سؤال · 9 صور)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(ACTION_RESEARCH_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isAr
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            أصول البحث الإجرائي ({ACTION_RESEARCH_QUESTIONS.length} سؤال · 19 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(INCLUSIVE_DESIGN_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isIid
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {INCLUSIVE_DESIGN_COURSE_NAME} ({INCLUSIVE_DESIGN_QUESTIONS.length} سؤال · 21 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(EDU_RESEARCH_ACTION_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isEra
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {EDU_RESEARCH_ACTION_COURSE_NAME} ({EDU_RESEARCH_ACTION_QUESTIONS.length} سؤال · 17 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(EDU_THOUGHT_APPS_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isEta
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {EDU_THOUGHT_APPS_COURSE_NAME} ({EDU_THOUGHT_APPS_QUESTIONS.length} سؤال · 32 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(SUBJECT_KNOWLEDGE_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isSks
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {SUBJECT_KNOWLEDGE_COURSE_NAME} ({SUBJECT_KNOWLEDGE_QUESTIONS.length} سؤال · 16 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isTsk1
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME} ({TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.length} سؤال · 21 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(SOCIAL_PSYCHOLOGY_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isSoc
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {SOCIAL_PSYCHOLOGY_COURSE_NAME} ({SOCIAL_PSYCHOLOGY_QUESTIONS.length} سؤال · 26 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(ACTION_RESEARCH_CURR_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isArc
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {ACTION_RESEARCH_CURR_COURSE_NAME} ({ACTION_RESEARCH_CURR_QUESTIONS.length} سؤال · 13 صورة)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCourseId(ASSESSMENT_LEARNING_1_COURSE_ID);
              setLightboxPageNo(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              isAl1
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            {ASSESSMENT_LEARNING_1_COURSE_NAME} ({ASSESSMENT_LEARNING_1_QUESTIONS.length} سؤال · 16 صورة)
          </button>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-xs font-bold text-[#D4AF37]">
              {isBts
                ? `قسم التربوي · مقرر ${TEACHING_SKILLS_COURSE_NAME} (مسار 2 / 431) · ${TEACHING_SKILLS_QUESTIONS.length} سؤال بابل شيت`
                : isAr
                ? `قسم التربوي · مقرر ${ACTION_RESEARCH_COURSE_NAME} (مسار 2 / 431 — 2026 م) · ${ACTION_RESEARCH_QUESTIONS.length} سؤال بابل شيت`
                : isIid
                ? `قسم التربوي · مقرر ${INCLUSIVE_DESIGN_COURSE_NAME} (مسار 2 / 431 — الفصل الأول) · ${INCLUSIVE_DESIGN_QUESTIONS.length} سؤال بابل شيت`
                : isEra
                ? `قسم التربوي · مقرر ${EDU_RESEARCH_ACTION_COURSE_NAME} (مسار 2 / 431 — 2027) · ${EDU_RESEARCH_ACTION_QUESTIONS.length} سؤال موضوعي + 26 مقالي نموذجي`
                : isEta
                ? `قسم التربوي · مقرر ${EDU_THOUGHT_APPS_COURSE_NAME} (مسار 2 / 431 — بايونيرز) · ${EDU_THOUGHT_APPS_QUESTIONS.length} سؤال صواب وخطأ`
                : isSks
                ? `قسم التربوي · مقرر ${SUBJECT_KNOWLEDGE_COURSE_NAME} (مسار 2 / 431 — بايونيرز) · ${SUBJECT_KNOWLEDGE_QUESTIONS.length} سؤال موضوعي + 4 مقالي`
                : isTsk1
                ? `قسم التربوي · مقرر ${TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME} (مسار 2 / 431 — بايونيرز) · ${TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.length} سؤال موضوعي + 3 مقالي`
                : isSoc
                ? `قسم التربوي · مقرر اختياري: ${SOCIAL_PSYCHOLOGY_COURSE_NAME} (مسار 2 / 431 — 2026) · ${SOCIAL_PSYCHOLOGY_QUESTIONS.length} سؤال موضوعي + 10 مقالي`
                : isArc
                ? `قسم التربوي · ${ACTION_RESEARCH_CURR_COURSE_NAME} (مسار 2 / 431 — بايونيرز) · ${ACTION_RESEARCH_CURR_QUESTIONS.length} سؤال موضوعي + 5 مقالي`
                : isAl1
                ? `قسم التربوي · ${ASSESSMENT_LEARNING_1_COURSE_NAME} (مسار 2 / 431 — بايونيرز) · ${ASSESSMENT_LEARNING_1_QUESTIONS.length} سؤال موضوعي + 24 مقالي`
                : `قسم التربوي · مقرر تطبيقات تكنولوجيا التعلم · استوديو الإنفوجرافيك وبنك الـ ${LEARNING_TECH_APPS_QUESTIONS.length} سؤالاً`}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold leading-snug">
              {isBts
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة المصوّرة (الغلاف + ص 1–8)'
                : isAr
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–18)'
                : isIid
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–20)'
                : isEra
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–16)'
                : isEta
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–31)'
                : isSks
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–15)'
                : isTsk1
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–20)'
                : isSoc
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–25)'
                : isArc
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 2–13)'
                : isAl1
                ? 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + المذكرة الكاملة (الغلاف + ص 1–15)'
                : 'سلسلة لوحات المذاكرة بخط كمبيوتر منسّق (Word) + بنك الأسئلة الكامل (ص 1–52)'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed tabular-nums">
              {isBts ? (
                <>
                  <strong className="text-[#D4AF37]">100 سؤال صح وغلط صافي</strong> (بابل شيت
                  بدون بم تفسر/ما النتائج) داخل {TEACHING_SKILLS_EXAM_COUNT} امتحانات + 9 صور
                  أصلية معدولة ومرتّبة (الغلاف + ص 1 ← ص 8)!
                </>
              ) : isAr ? (
                <>
                  <strong className="text-[#D4AF37]">{ACTION_RESEARCH_QUESTIONS.length} سؤال صح وغلط صافي</strong>{' '}
                  (بابل شيت بدون بم تفسر/ما النتائج) داخل {ACTION_RESEARCH_EXAM_COUNT} امتحانات +
                  19 صورة أصلية معدولة ومرتّبة (الغلاف + ص 1–12 أسئلة + ص 13–18 ملخص نظري)!
                </>
              ) : isIid ? (
                <>
                  <strong className="text-[#D4AF37]">{INCLUSIVE_DESIGN_QUESTIONS.length} سؤال بابل شيت</strong>{' '}
                  (تدريب ص 1 + 150 صح وغلط + 80 اختر بدون مقالي) داخل {INCLUSIVE_DESIGN_EXAM_COUNT}{' '}
                  امتحانات + 21 صورة أصلية مرتّبة (الغلاف + ص 1 ← ص 20)!
                </>
              ) : isEra ? (
                <>
                  <strong className="text-[#D4AF37]">{EDU_RESEARCH_ACTION_QUESTIONS.length} سؤال بابل شيت</strong>{' '}
                  (50 صح وغلط + 40 اختر) داخل {EDU_RESEARCH_ACTION_EXAM_COUNT} امتحانات + 26 سؤالاً
                  مقالياً نموذجياً داخل 6 لوحات إنفوجرافيك + 17 صورة مرتّبة (الغلاف + ص 1 ← ص 16)!
                </>
              ) : isEta ? (
                <>
                  <strong className="text-[#D4AF37]">{EDU_THOUGHT_APPS_QUESTIONS.length} سؤال صواب وخطأ صافي</strong>{' '}
                  (بابل شيت مرتّب ص 1 ← ص 21 بدون مقالي) داخل {EDU_THOUGHT_APPS_EXAM_COUNT}{' '}
                  امتحانات + 11 صفحة ملخص نظري في 7 لوحات كمبيوتر + 32 صورة أصلية مرتّبة!
                </>
              ) : isSks ? (
                <>
                  <strong className="text-[#D4AF37]">{SUBJECT_KNOWLEDGE_QUESTIONS.length} سؤال بابل شيت</strong>{' '}
                  (128 صح وغلط + 38 اختيار من متعدد) داخل {SUBJECT_KNOWLEDGE_EXAM_COUNT}{' '}
                  امتحانات + 4 أسئلة مقالية نموذجية داخل 5 لوحات كمبيوتر + 16 صورة أصلية مرتّبة!
                </>
              ) : isTsk1 ? (
                <>
                  <strong className="text-[#D4AF37]">{TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.length} سؤال بابل شيت فريد</strong>{' '}
                  (40 اختيار من متعدد + 99 صح وغلط بعد حذف التكرار وتصحيح س15/س19/س53/س99) داخل{' '}
                  {TEACHING_SUBJECT_KNOWLEDGE_1_EXAM_COUNT} امتحانات + 3 موضوعات مقالية في 4 لوحات كمبيوتر + 21 صورة مرتّبة!
                </>
              ) : isSoc ? (
                <>
                  <strong className="text-[#D4AF37]">{SOCIAL_PSYCHOLOGY_QUESTIONS.length} سؤال بابل شيت فريد</strong>{' '}
                  (250 صح وغلط + 102 اختيار من متعدد بعد حذف التكرار) داخل {SOCIAL_PSYCHOLOGY_EXAM_COUNT}{' '}
                  امتحانات + 10 أسئلة مقالية نموذجية في 3 لوحات كمبيوتر + 26 صورة أصلية مرتّبة!
                </>
              ) : isArc ? (
                <>
                  <strong className="text-[#D4AF37]">{ACTION_RESEARCH_CURR_QUESTIONS.length} سؤال بابل شيت</strong>{' '}
                  (73 صح وغلط + 20 اختيار من متعدد) داخل {ACTION_RESEARCH_CURR_EXAM_COUNT}{' '}
                  امتحانات + 5 أسئلة مقالية نموذجية في 3 لوحات كمبيوتر + 13 صورة أصلية مرتّبة (الغلاف + ص 2–13)!
                </>
              ) : isAl1 ? (
                <>
                  <strong className="text-[#D4AF37]">{ASSESSMENT_LEARNING_1_QUESTIONS.length} سؤال بابل شيت</strong>{' '}
                  (150 صح وغلط + 150 اختيار من متعدد) داخل {ASSESSMENT_LEARNING_1_EXAM_COUNT}{' '}
                  امتحانات + 24 سؤالاً مقالياً نموذجياً في 4 لوحات كمبيوتر + 16 صورة مكتملة (الغلاف + ص 1–15)!
                </>
              ) : (
                <>
                  {LEARNING_TECH_TF_COUNT} صح وغلط · {LEARNING_TECH_MCQ_COUNT} اختر ·{' '}
                  {LEARNING_TECH_FILL_BLANK_COUNT} أكمل · {LEARNING_TECH_WHY_COUNT} بم تفسر ·{' '}
                  {LEARNING_TECH_RESULTS_COUNT} ما النتائج ={' '}
                  <strong className="text-[#D4AF37]">
                    {LEARNING_TECH_APPS_QUESTIONS.length} سؤالاً فريداً
                  </strong>{' '}
                  بدون تكرار داخل {LEARNING_TECH_EXAM_COUNT} امتحاناً!
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            {isLta && (
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handleDownloadAllPdf()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#D4AF37] text-[#0A192F] px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{exportingPdf ? 'جاري بناء الـ PDF...' : 'تحميل الـ 7 لوحات PDF واحد'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
            <button
              type="button"
              onClick={handleOpenExams}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/60 bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-bold text-[#D4AF37] whitespace-nowrap"
            >
              <span>
                الامتحانات (
                {isBts
                  ? TEACHING_SKILLS_QUESTIONS.length
                  : isAr
                  ? ACTION_RESEARCH_QUESTIONS.length
                  : isIid
                  ? INCLUSIVE_DESIGN_QUESTIONS.length
                  : isEra
                  ? EDU_RESEARCH_ACTION_QUESTIONS.length
                  : isEta
                  ? EDU_THOUGHT_APPS_QUESTIONS.length
                  : isSks
                  ? SUBJECT_KNOWLEDGE_QUESTIONS.length
                  : isTsk1
                  ? TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.length
                  : isSoc
                  ? SOCIAL_PSYCHOLOGY_QUESTIONS.length
                  : LEARNING_TECH_APPS_QUESTIONS.length}{' '}
                سؤال)
              </span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Clean 2-tab switcher */}
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('posters')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'posters'
                  ? 'bg-[#C89B3C] text-[#0A192F]'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <NotebookPen className="w-3.5 h-3.5" />
              <span>
                {isBts
                  ? 'لوحات الإنفوجرافيك المنسّقة (5 لوحات)'
                  : isAr
                  ? 'لوحات الإنفوجرافيك المنسّقة (6 لوحات)'
                  : isIid
                  ? 'لوحات الإنفوجرافيك المنسّقة (6 لوحات)'
                  : isEra
                  ? 'لوحات الإنفوجرافيك المنسّقة (6 لوحات)'
                  : isEta
                  ? 'لوحات الإنفوجرافيك المنسّقة (7 لوحات)'
                  : isSks
                  ? 'لوحات الإنفوجرافيك المنسّقة (5 لوحات)'
                  : 'لوحات الإنفوجرافيك المنسّقة (7 لوحات)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reference_pages')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'reference_pages'
                  ? 'bg-[#C89B3C] text-[#0A192F]'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>
                {isBts
                  ? 'المرجع الأصلي (الغلاف + ص 1–8)'
                  : isAr
                  ? 'المرجع الأصلي (الغلاف + ص 1–18)'
                  : isIid
                  ? 'المرجع الأصلي (الغلاف + ص 1–20)'
                  : isEra
                  ? 'المرجع الأصلي (الغلاف + ص 1–16)'
                  : isEta
                  ? 'المرجع الأصلي (الغلاف + ص 1–31)'
                  : isSks
                  ? 'المرجع الأصلي (الغلاف + ص 1–15)'
                  : 'المرجع الأصلي (صور ص 1–52)'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEditingBranding((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 hover:border-[#D4AF37] px-3.5 py-2 text-xs font-bold text-slate-100 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>{editingBranding ? 'إخفاء تعديل الهوية' : 'تعديل الاسم / اللوجو / الرقم'}</span>
          </button>
        </div>

        {/* Live Branding Customizer (stamps ALL 7 posters instantaneously) */}
        {editingBranding && (
          <div className="rounded-xl border border-[#D4AF37]/40 bg-white/5 p-4 space-y-3 no-print">
            <p className="text-xs font-bold text-[#D4AF37]">
              بيانات الترويسة والشعار المطبوعة على كل لوحة إنفوجرافيك (تُحفظ تلقائياً على جهازك):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">اسمك على اللوحات</label>
                <input
                  type="text"
                  value={branding.teacherName}
                  onChange={(e) => setBranding((p) => ({ ...p, teacherName: e.target.value }))}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">الصفة (معلم / زميل)</label>
                <input
                  type="text"
                  value={branding.roleTitle}
                  onChange={(e) => setBranding((p) => ({ ...p, roleTitle: e.target.value }))}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">أرقام التواصل / الواتساب</label>
                <input
                  type="text"
                  value={branding.phones}
                  onChange={(e) => setBranding((p) => ({ ...p, phones: e.target.value }))}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">الشعار (اللوجو)</label>
                <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 w-full rounded-lg border border-[#D4AF37]/60 bg-[#C89B3C]/15 hover:bg-[#C89B3C]/25 px-3 py-1.5 text-xs font-bold text-[#D4AF37]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع صورة لوجو</span>
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={branding.footerTag}
                onChange={(e) => setBranding((p) => ({ ...p, footerTag: e.target.value }))}
                aria-label="نص التذييل"
                className="flex-1 min-w-[220px] rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              />
              {branding.logoDataUrl !== '/icon.svg' && (
                <button
                  type="button"
                  onClick={() => setBranding((p) => ({ ...p, logoDataUrl: '/icon.svg' }))}
                  className="text-[11px] text-slate-300 hover:text-white underline"
                >
                  استعادة شعار المنصة
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* COURSE 2: المهارات الأساسية في التدريس (5 posters + 9 upright photos) */}
      {/* ===================================================================== */}
      {isBts && (
        <TeachingSkillsInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 3: أصول البحث الإجرائي والبحوث التشاركية (6 Word posters + 19) */}
      {/* ===================================================================== */}
      {isAr && (
        <ActionResearchInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 4: تصميم التعليم الشامل (6 Word posters + 21 upright photos)   */}
      {/* ===================================================================== */}
      {isIid && (
        <InclusiveDesignInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 5: البحث التربوي وبحوث الفعل (6 Word posters + 17 photos)       */}
      {/* ===================================================================== */}
      {isEra && (
        <EduResearchActionInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 6: تطبيقات الفكر التربوي (7 Word posters + 32 photos)           */}
      {/* ===================================================================== */}
      {isEta && (
        <EduThoughtAppsInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 7: معارف المادة ومهاراتها (5 Word posters + 16 photos)           */}
      {/* ===================================================================== */}
      {isSks && (
        <SubjectKnowledgeInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 8: تدريس معارف ومهارات المادة (1) (4 Word posters + 21 photos) */}
      {/* ===================================================================== */}
      {isTsk1 && (
        <TeachingSubjectKnowledge1InfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 9: علم النفس الاجتماعي (3 Word posters + 26 photos)             */}
      {/* ===================================================================== */}
      {isSoc && (
        <SocialPsychologyInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 10: البحث الإجرائي (قسم المناهج وطرق التدريس) (3 Word + 13)  */}
      {/* ===================================================================== */}
      {isArc && (
        <ActionResearchCurrInfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* COURSE 11: تقويم التعليم والتعلم 1 (4 Word posters + 16 photos)       */}
      {/* ===================================================================== */}
      {isAl1 && (
        <AssessmentLearning1InfographicContent
          ctx={ctx}
          branding={branding}
          activeTab={activeTab}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 1: 7 BRANDED WORD-STYLE PRINT INFOGRAPHIC POSTERS                 */}
      {/* ===================================================================== */}
      {isLta && activeTab === 'posters' && (
        <div className="space-y-8">
          {/* Quick Index Strip */}
          <div className="flex flex-wrap items-center gap-2 no-print">
            {POSTER_META_LIST.map((p) => (
              <a
                key={p.id}
                href={`#${p.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>
                  {p.num}. {p.title.split('(')[0].trim()}
                </span>
              </a>
            ))}
          </div>

          {/* Key Numbers Callout Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 no-print">
            {INFOGRAPHIC_KEY_NUMBERS.map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-center space-y-0.5"
              >
                <p className="text-xl font-bold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                  {m.value}
                </p>
                <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                  {m.label}
                </p>
              </div>
            ))}
          </div>

          {/* POSTER 1: AR & 2023 Global Trends */}
          <div id="poster_1">
            {renderPosterShell(
              'poster_1',
              1,
              'الواقع المعزز (AR) والتوجهات العالمية 2023',
              '01-الواقع-المعزز-والميتافيرس',
              'ملخص الصفحات (1 ← 4 · 19) من المذكرة الأساسية',
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="rounded-xl border-2 border-[#0A192F]/70 bg-white/85 p-4 space-y-1.5">
                    <p className="text-sm font-bold text-[#0A192F] bg-[#D4AF37]/30 inline-block px-2 py-0.5 rounded">
                      ما هو الواقع المعزز (Augmented Reality)؟
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-800">
                      تكنولوجيا ثلاثية الأبعاد <strong>تدمج بين الواقع الحقيقي والواقع الافتراضي</strong>{' '}
                      في الوقت الحقيقي — فيشعر الطالب أنه يتفاعل مع العالم الحقيقي مُعزّزاً بأدوات رقمية.
                    </p>
                  </div>
                  <div className="rounded-xl border-2 border-[#0A192F]/70 bg-white/85 p-4 space-y-1.5">
                    <p className="text-sm font-bold text-[#0A192F] bg-emerald-300/35 inline-block px-2 py-0.5 rounded">
                      أشكاله ومكوناته (موضع امتحان!)
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-800">
                      • <strong>الأشكال الـ 3:</strong> الأكواد (QR) + الصور ثلاثية الأبعاد 3D + الصور المتحركة (وليس الأكواد فقط!).
                      <br />• <strong>المكونات:</strong> أجهزة محمولة / كاميرات + برمجيات الواقع المعزز.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border-2 border-[#C89B3C] bg-[#0A192F]/5 p-4 space-y-3">
                  <p className="text-sm font-bold text-[#0A192F] text-center">
                    التوجهات العالمية الخمسة لاستخدام التكنولوجيا في التعليم لعام 2023 (ص 4)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    {INFOGRAPHIC_GLOBAL_TRENDS_2023.map((t) => (
                      <div
                        key={t.rank}
                        className="rounded-xl border border-[#0A192F]/40 bg-white/95 p-3 text-center space-y-1"
                      >
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#0A192F] text-[#D4AF37] text-xs font-bold tabular-nums">
                          {t.rank}
                        </span>
                        <p className="text-xs font-bold text-[#0A192F]">{t.titleAr}</p>
                        <p className="text-[10px] font-mono text-[#9A721C]">{t.titleEn}</p>
                        <p className="text-[11px] text-slate-700 leading-snug">{t.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-600/50 bg-amber-100/70 p-3 text-xs sm:text-sm font-semibold text-[#0A192F]">
                  <strong>تذكّر سريع:</strong> شركة <strong>«ليندن لاب»</strong> هي التي أطلقت{' '}
                  <strong>Second Life</strong> · وتطبيق <strong>Sloodle</strong> يدمج بين{' '}
                  <strong>Moodle</strong> و<strong>Second Life</strong>!
                </div>
              </div>
            )}
          </div>

          {/* POSTER 2: Educational Infographic */}
          <div id="poster_2">
            {renderPosterShell(
              'poster_2',
              2,
              'الإنفوجرافيك التعليمي',
              '02-الإنفوجرافيك-التعليمي',
              'الفرق بين الثابت والمتحرك والتفاعلي وإسهاماته (ص 5 ← 8 · 20)',
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {[
                    { title: '1) الثابت (Static)', bg: 'bg-sky-100/70 border-sky-700/50', desc: INFOGRAPHIC_TYPES_MATRIX.map((r) => `${r.criterion}: ${r.colA}`) },
                    { title: '2) المتحرك (Animated)', bg: 'bg-amber-100/75 border-amber-700/50', desc: INFOGRAPHIC_TYPES_MATRIX.map((r) => `${r.criterion}: ${r.colB}`) },
                    { title: '3) التفاعلي (Interactive)', bg: 'bg-emerald-100/70 border-emerald-700/50', desc: INFOGRAPHIC_TYPES_MATRIX.map((r) => `${r.criterion}: ${r.colC}`) },
                  ].map((card) => (
                    <div key={card.title} className={`rounded-xl border-2 p-4 space-y-2 ${card.bg}`}>
                      <p className="text-sm font-bold text-[#0A192F]">{card.title}</p>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-800">
                        {card.desc.map((line) => (
                          <li key={line}>• {line}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border-2 border-[#0A192F]/70 bg-white/90 p-4 space-y-2">
                  <p className="text-sm font-bold text-[#0A192F] bg-[#D4AF37]/30 inline-block px-2 py-0.5 rounded">
                    لماذا ينجح الإنفوجرافيك في التعليم؟ (أهم المميزات)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-slate-800">
                    <p>✓ يخاطب العين وحاسة البصر مباشرة.</p>
                    <p>✓ يلخص الموضوعات الكبيرة في صورة كلية مترابطة.</p>
                    <p>✓ يثبّت المعلومات في ذهن الطالب لوقت أطول.</p>
                    <p>✓ ينظّم البيانات مع رواية القصص البصرية.</p>
                    <p>✓ يظهر العلاقات بين المفاهيم بأبسط الطرق.</p>
                    <p>✓ فعّال في التعليم العادي والتعلم عن بعد معًا.</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* POSTER 3: Platforms & Moodle Comparison */}
          <div id="poster_3">
            {renderPosterShell(
              'poster_3',
              3,
              'المنصات التعليمية ونظام Moodle',
              '03-المنصات-وموودل',
              'مقارنة مفتوح المصدر بالتجاري + شروط التعلم الإلكتروني (ص 8 ← 13 · 52)',
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="rounded-xl border-2 border-emerald-700/60 bg-emerald-50/90 p-4 space-y-2">
                    <p className="text-sm font-bold text-[#0A192F]">
                      مفتوح المصدر — Moodle (عام 2003)
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800">
                      <li>✓ مجاني تماماً ومرن وقابل للتعديل والتطوير.</li>
                      <li>✓ يدعم أكثر من <strong>75 لغة</strong> من ضمنها العربية.</li>
                      <li>✓ يتيح حفظ سجلات الدردشة السابقة.</li>
                      <li>✓ يوفر نسخ احتياطي لمحتويات المقرر.</li>
                      <li>✓ يسمح للمعلم بتتبع مسارات الطلاب ومراقبتهم.</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border-2 border-[#0A192F]/60 bg-white/90 p-4 space-y-2">
                    <p className="text-sm font-bold text-[#0A192F]">
                      تجاري مغلق — Blackboard / WebCT / Ecollege
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800">
                      {INFOGRAPHIC_PLATFORMS_COMPARISON.map((row) => (
                        <li key={row.criterion}>
                          • <strong>{row.criterion}:</strong> {row.colB}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="rounded-xl border-2 border-[#C89B3C] bg-amber-100/70 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-[#0A192F]">
                  <div>
                    <p className="font-bold mb-1">الشروط الأساسية لأنظمة التعلم الإلكتروني (ص 52):</p>
                    <p>✓ التواصل · ✓ التوصيل · ✓ الدعم (<strong>ما عدا: الترابط!</strong>)</p>
                  </div>
                  <div>
                    <p className="font-bold mb-1">تزامني أم لاتزامني؟ (ص 51):</p>
                    <p>
                      • منتديات المناقشة <strong>Forums</strong> ← لاتزامني
                      <br />• غرف المحادثة <strong>Chatting Rooms</strong> ← تزامني
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* POSTER 4: Moodle 7 User Roles Mind Map */}
          <div id="poster_4">
            {renderPosterShell(
              'poster_4',
              4,
              'الأدوار السبعة لمستخدمي نظام Moodle',
              '04-أدوار-مستخدمي-موودل',
              'خريطة ذهنية سريعة لحفظ الصلاحيات السبع بدون خلط (ص 13)',
              <div className="space-y-4">
                <div className="flex justify-center">
                  <div className="rounded-2xl bg-[#0A192F] text-[#D4AF37] border-4 border-[#C89B3C] px-8 py-3 text-center">
                    <p className="text-lg font-bold">نظام إدارة التعلم Moodle</p>
                    <p className="text-[11px] text-slate-200">7 أدوار مستخدمين رئيسية</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {INFOGRAPHIC_MOODLE_ROLES.map((r, i) => (
                    <div
                      key={r.roleEn}
                      className="rounded-xl border-2 border-[#0A192F]/50 bg-white/95 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#C89B3C] text-[#0A192F] text-xs font-bold tabular-nums">
                          {i + 1}
                        </span>
                        <span className="text-[10px] font-mono text-[#0A192F]/70">{r.roleEn}</span>
                      </div>
                      <p className="text-sm font-bold text-[#0A192F] pt-0.5">{r.roleAr}</p>
                      <p className="text-xs text-slate-700 leading-relaxed">{r.scope}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* POSTER 5: Artificial Intelligence */}
          <div id="poster_5">
            {renderPosterShell(
              'poster_5',
              5,
              'الذكاء الاصطناعي في التعليم (AI)',
              '05-الذكاء-الاصطناعي',
              'الأهداف · التطبيقات · التحديات والأخلاقيات (ص 14 ← 17 · 24 · 27)',
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="rounded-xl border-2 border-[#0A192F]/60 bg-sky-50/90 p-4 space-y-2">
                  <p className="text-sm font-bold text-[#0A192F] bg-sky-200/70 inline-block px-2 py-0.5 rounded">
                    1) الأهداف التربوية
                  </p>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800">
                    <li>• تفريد التعلم وفق سرعة وقدرات كل طالب.</li>
                    <li>• تغذية راجعة فورية لتصحيح الأخطاء.</li>
                    <li>• دعم المعلم في التحليل والتقويم.</li>
                    <li>• تقليل الأعباء الإدارية المتكررة.</li>
                  </ul>
                </div>
                <div className="rounded-xl border-2 border-[#C89B3C] bg-amber-50/90 p-4 space-y-2">
                  <p className="text-sm font-bold text-[#0A192F] bg-[#D4AF37]/40 inline-block px-2 py-0.5 rounded">
                    2) أبرز التطبيقات
                  </p>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800">
                    <li>• أنظمة التدريس الذكية (ITS).</li>
                    <li>• المساعدات الافتراضية والروبوتات التعليمية.</li>
                    <li>• التصحيح الآلي والتقييم التكيّفي.</li>
                    <li>• ترجمة المحتوى وتحليل بيانات الأداء.</li>
                  </ul>
                </div>
                <div className="rounded-xl border-2 border-rose-700/50 bg-rose-50/85 p-4 space-y-2">
                  <p className="text-sm font-bold text-[#0A192F] bg-rose-200/70 inline-block px-2 py-0.5 rounded">
                    3) التحديات والأخلاقيات
                  </p>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800">
                    <li>• حماية خصوصية بيانات الطلاب.</li>
                    <li>• التكلفة والبنية التحتية الرقمية.</li>
                    <li>• الحاجة لتدريب المعلمين باستمرار.</li>
                    <li>• لا يستبدل دور المعلم الإنساني!</li>
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* POSTER 6: ADDIE + 3 Computer Approaches (P.49) */}
          <div id="poster_6">
            {renderPosterShell(
              'poster_6',
              6,
              'نموذج ADDIE ومداخل الكمبيوتر الـ 3 (ص 49)',
              '06-نموذج-ADDIE-ومداخل-الحاسب',
              'خطوات التصميم التعليمي الخمسة + جدول الدور الأساسي الذي يتكرر في الامتحان',
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  {INFOGRAPHIC_ADDIE_STEPS.map((s, idx) => (
                    <div
                      key={s.titleEn}
                      className="rounded-xl border-2 border-[#0A192F]/55 bg-white/95 p-3 text-center space-y-1"
                    >
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A192F] text-[#D4AF37] font-bold text-sm">
                        {s.letter}
                      </span>
                      <p className="text-[10px] font-mono text-[#9A721C] tabular-nums">
                        {idx + 1}/5 · {s.titleEn}
                      </p>
                      <p className="text-sm font-bold text-[#0A192F]">{s.titleAr}</p>
                      <p className="text-[11px] text-slate-700 leading-snug">{s.desc}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border-2 border-[#C89B3C] bg-white/95 p-4 space-y-2.5">
                  <p className="text-sm font-bold text-[#0A192F] bg-[#D4AF37]/35 inline-block px-2.5 py-0.5 rounded">
                    مداخل الكمبيوتر التعليمي — من له الدور الأساسي؟ (س 27–30 ص 49)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs sm:text-sm">
                    {INFOGRAPHIC_COMPUTER_APPROACHES.map((row) => (
                      <div
                        key={row.criterion}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1"
                      >
                        <p className="font-bold text-[#0A192F]">{row.criterion}</p>
                        <p className="font-bold text-[#9A721C]">{row.colA}</p>
                        <p className="text-xs text-slate-700">{row.colB}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#0A192F]/40 bg-emerald-50/90 p-3 text-xs sm:text-sm text-[#0A192F]">
                  <strong>خلاصة ص 42:</strong> تهدف تكنولوجيا التعلم إلى{' '}
                  <strong>علم نظري تطبيقي</strong> · مجالاتها الفرعية <strong>5 مجالات فقط</strong>{' '}
                  (التصميم، التطوير، الاستخدام، الإدارة، التقويم) · شروط الوسيلة الجيدة:{' '}
                  <strong>البساطة</strong> · الأخطاء قد تكون علمية أو لغوية أو فنية.
                </div>
              </div>
            )}
          </div>

          {/* POSTER 7: Golden Exam Traps Cheat-Sheet */}
          <div id="poster_7">
            {renderPosterShell(
              'poster_7',
              7,
              'ورقة القواعد الذهبية وأهم أفخاخ الامتحان',
              '07-أفخاخ-الامتحان-والقواعد-الذهبية',
              'مراجعة ليلة الامتحان — كل أسئلة «ما عدا» والفخاخ المكررة (ص 1 ← 52)',
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {INFOGRAPHIC_EXAM_TRAPS.map((trap, i) => (
                  <div
                    key={trap.id}
                    className="rounded-xl border-2 border-[#0A192F]/45 bg-white/95 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded">
                        <AlertTriangle className="w-3 h-3" />
                        <span>
                          {i + 1}) {trap.badge}
                        </span>
                      </span>
                      <span className="text-[11px] font-bold text-[#9A721C] tabular-nums">
                        ص {trap.refPage}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#0A192F] leading-snug">
                      {trap.statement}
                    </p>
                    <p className="text-xs font-bold text-emerald-800">
                      ✓ {trap.correctAnswer}
                    </p>
                    <p className="text-[11px] text-slate-600">{trap.tip}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SEPARATE ORIGINAL BOOKLET REFERENCE (ORDERED PHOTOS 1 -> 52)   */}
      {/* ===================================================================== */}
      {isLta && activeTab === 'reference_pages' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#0A192F] dark:text-white">
                  المرجع الأصلي المصوّر (ص 1 ← ص 52)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  هذا التبويب مرجع اختياري للرجوع لنص المذكرة الأصلي — أما الإنفوجرافيك المنسّق بخط كمبيوتر واضح (Word) وبهويتك فموجود في التبويب الأول.
                </p>
              </div>
              <a
                href={LEARNING_TECH_BOOKLET_PDF_PATH}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] px-3.5 py-2 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>فتح ملف PDF الأصلي</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSectionFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                    sectionFilter === 'all'
                      ? 'bg-[#0A192F] text-[#D4AF37] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  الكل (52)
                </button>
                {BOOKLET_SECTIONS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSectionFilter(sec.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap tabular-nums ${
                      sectionFilter === sec.id
                        ? 'bg-[#0A192F] text-[#D4AF37] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {sec.shortTitle} ({sec.pageFrom}–{sec.pageTo})
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={52}
                    value={jumpPageInput}
                    onChange={(e) => setJumpPageInput(e.target.value)}
                    placeholder="ص 1–52"
                    className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs text-center tabular-nums"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1 text-xs font-bold"
                  >
                    فتح
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => {
                    setGlobalRotation((r) => stepRotation(r, -1));
                    setPageRotations({});
                  }}
                  title="تدوير الكل لليسار 90°"
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGlobalRotation((r) => stepRotation(r, 1));
                    setPageRotations({});
                  }}
                  title="تدوير الكل لليمين 90°"
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث برقم الصفحة أو الموضوع..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={topicFilter}
                onChange={(e) =>
                  setTopicFilter(e.target.value as 'all' | LearningTechTopicKey | 'mixed')
                }
                aria-label="تصفية حسب المحور"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">كل المحاور</option>
                <option value="ar">الواقع المعزز</option>
                <option value="metaverse">الميتافيرس وتوجهات 2023</option>
                <option value="infographic">الإنفوجرافيك التعليمي</option>
                <option value="platforms">المنصات التعليمية وMoodle</option>
                <option value="ai">الذكاء الاصطناعي</option>
                <option value="edtech">أساسيات تكنولوجيا التعليم وADDIE</option>
                <option value="mixed">مراجعات شاملة</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
            {filteredPages.map((p) => {
              const rot = getPageRotation(p.pageNumber);
              const isSideways = rot === 90 || rot === 270;
              const sec = sectionById.get(p.sectionId);
              const failed = brokenImages[p.pageNumber];

              return (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => openPage(p.pageNumber)}
                  className="group text-right rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] bg-white dark:bg-slate-900 overflow-hidden transition-colors flex flex-col"
                >
                  <div className="relative w-full aspect-[3/4] overflow-hidden bg-slate-100 dark:bg-slate-800/80">
                    {failed ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center gap-1.5">
                        <FileText className="w-6 h-6 text-[#C89B3C]" />
                        <span className="text-xs font-bold tabular-nums">صفحة {p.pageNumber}</span>
                      </div>
                    ) : (
                      <img
                        src={p.imagePath}
                        alt={`صفحة ${p.pageNumber} — ${p.topicLabel}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [p.pageNumber]: true }))
                        }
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
                                objectFit: 'cover',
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
                      />
                    )}
                    <span className="absolute top-2 right-2 rounded-lg bg-[#0A192F]/90 text-[#D4AF37] px-2 py-0.5 text-[11px] font-bold tabular-nums">
                      ص {String(p.pageNumber).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {p.topicLabel}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 tabular-nums">
                      {p.questionRange} · {sec?.shortTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox Reader */}
      {lightboxPage && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label={`عارض صفحة ${lightboxPage.pageNumber}`}
          className="fixed inset-0 z-[90] bg-[#0A192F]/95 backdrop-blur-sm flex flex-col text-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#D4AF37] tabular-nums">
                صفحة {lightboxPage.pageNumber} / 52 — {lightboxPage.topicLabel}
              </p>
              <p className="text-[11px] text-slate-300 truncate tabular-nums">
                {LEARNING_TECH_BOOKLET_META.author} · {lightboxPage.questionRange}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => rotateSinglePage(lightboxPage.pageNumber, -1)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-white/20 hover:bg-white/10"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => rotateSinglePage(lightboxPage.pageNumber, 1)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-white/20 hover:bg-white/10"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 2 ? 1.5 : 1))}
                disabled={lightboxZoom === 1}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-white/20 hover:bg-white/10 disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 1 ? 1.5 : 2))}
                disabled={lightboxZoom === 2}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-white/20 hover:bg-white/10 disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxPageNo(null)}
                aria-label="إغلاق"
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 overflow-auto flex items-center justify-center p-4 sm:p-8">
            <button
              type="button"
              disabled={lightboxPage.pageNumber <= 1}
              onClick={() => openPage(lightboxPage.pageNumber - 1)}
              className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 inline-flex items-center justify-center h-11 w-11 rounded-full bg-[#0A192F]/80 border border-[#D4AF37]/50 text-[#D4AF37] disabled:opacity-30"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            {(() => {
              const rot = getPageRotation(lightboxPage.pageNumber);
              const isSideways = rot === 90 || rot === 270;
              return (
                <img
                  src={lightboxPage.imagePath}
                  alt={`صفحة ${lightboxPage.pageNumber}`}
                  referrerPolicy="no-referrer"
                  style={{
                    transform: `rotate(${rot}deg) scale(${lightboxZoom})`,
                    maxWidth: isSideways ? '74vh' : '86vw',
                    maxHeight: isSideways ? '86vw' : '74vh',
                  }}
                  className="rounded-lg shadow-2xl object-contain transition-transform duration-150 select-none"
                />
              );
            })()}
            <button
              type="button"
              disabled={lightboxPage.pageNumber >= BOOKLET_PAGES.length}
              onClick={() => openPage(lightboxPage.pageNumber + 1)}
              className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 inline-flex items-center justify-center h-11 w-11 rounded-full bg-[#0A192F]/80 border border-[#D4AF37]/50 text-[#D4AF37] disabled:opacity-30"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          <div className="px-4 py-3 border-t border-white/10 shrink-0 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-300 truncate">{lightboxPage.summaryNote}</p>
            <div className="flex items-center gap-3 flex-1 max-w-md justify-end">
              <button
                type="button"
                disabled={lightboxPage.pageNumber <= 1}
                onClick={() => openPage(lightboxPage.pageNumber - 1)}
                className="inline-flex items-center gap-1 text-xs font-bold disabled:opacity-30"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>السابقة</span>
              </button>
              <input
                type="range"
                min={1}
                max={BOOKLET_PAGES.length}
                value={lightboxPage.pageNumber}
                onChange={(e) => openPage(Number(e.target.value))}
                className="flex-1 accent-[#C89B3C]"
              />
              <span className="text-xs font-bold text-[#D4AF37] tabular-nums">
                {lightboxPage.pageNumber} / 52
              </span>
              <button
                type="button"
                disabled={lightboxPage.pageNumber >= BOOKLET_PAGES.length}
                onClick={() => openPage(lightboxPage.pageNumber + 1)}
                className="inline-flex items-center gap-1 text-xs font-bold disabled:opacity-30"
              >
                <span>التالية</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
