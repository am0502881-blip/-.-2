import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FileDown,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import JSZip from 'jszip';
import { getAuthHeader } from '../lib/firebase';
import {
  deletePublishedPosterDeck,
  fetchPublishedPosterDecks,
  makeId,
  saveLibraryItem,
  savePublishedPosterDeck,
} from '../services/platformService';
import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  type DiplomaCourse,
  type DiplomaDepartment,
  type DiplomaExam,
  type DiplomaSource,
  type Exam,
  type LibraryItem,
  type PlatformSettings,
  type StageType,
} from '../types';
import {
  POSTER_ILLUSTRATION_LABELS,
  POSTER_THEMES,
  type PosterDeckBlueprint,
  type PosterDensityMode,
  type PosterEdition,
  type PosterFidelityMode,
  type PosterIllustrationKey,
  type PosterLaunchPrefill,
  type PosterLayoutType,
  type PosterMode,
  type PosterPage,
  type PosterPageSize,
  type PosterTargetAudience,
  type PosterThemeId,
  type PublishedPosterDeck,
} from '../types/poster';
import {
  PosterRenderer,
  UnifiedCurriculumPosterBoard,
  getPosterCanvasDimensions,
} from './poster/PosterRenderer';
import {
  PosterFlashcardsModal,
  PosterPdfBookletModal,
  PosterQuickQuizModal,
} from './poster/PosterStudyToolkit';
import { buildAudioNarrationScript, requestTtsRecapAudio } from '../lib/posterStudyUtils';
import { PageAudioNoteRecorder } from './PageAudioNoteRecorder';
import { VisualMindMapModal } from './VisualMindMapModal';
import {
  copyTextSafely,
  formatUserError,
  getShareableAppOrigin,
  safeParseJsonResponse,
} from '../lib/clipboard';
import type { CurriculumEntry } from '../types/curriculum';
import type { DesignCatalogTemplate } from '../types/designCatalog';
import { selectTemplateForTask } from '../services/designCatalogEngine';
import { GoogleAiAuditPanel } from './GoogleAIAssistantBar';

interface PosterStudioViewProps {
  libraryItems: LibraryItem[];
  exams: Exam[];
  settings: PlatformSettings;
  prefill?: PosterLaunchPrefill | null;
  diplomaSources?: DiplomaSource[];
  diplomaExams?: DiplomaExam[];
  diplomaDepartments?: DiplomaDepartment[];
  diplomaCourses?: DiplomaCourse[];
  lockedDepartmentId?: string;
  defaultAudience?: PosterTargetAudience;
  curriculumEntries?: CurriculumEntry[];
  designCatalog?: DesignCatalogTemplate[];
  onClearPrefill?: () => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  initialStudioTab?: 'studio' | 'archive';
}

const MODE_OPTIONS: Array<{ id: PosterMode; label: string; desc: string }> = [
  { id: 'auto', label: 'تلقائي ذكي', desc: 'يحلل النص ويختار القالب الأنسب' },
  { id: 'cover', label: 'غلاف مذكرة / مراجعة', desc: 'غلاف فخم بفهرس الدروس والبيانات' },
  { id: 'infographic_split', label: 'بوستر انفوجرافيك مقسّم', desc: 'مقارنات + صور توضيحية + تريكات' },
  { id: 'lesson_cards', label: 'بطاقات دروس متتابعة', desc: 'سلسلة بطاقات ملونة درساً بدرس' },
  { id: 'exam_sheet', label: 'امتحان مصوّر', desc: 'تقسيم آلي لصفحات الأسئلة + الإجابة' },
  { id: 'final_revision', label: 'باقة مراجعة نهائية', desc: 'غلاف + ملخصات + أسئلة متوقعة' },
];

function createSampleBlueprint(settings: PlatformSettings): PosterDeckBlueprint {
  const teacherName = settings.teacherName || 'MR. Ahmed Aboo';
  const phonePrimary = settings.phones?.[0] || '01069128848';
  const phoneSecondary = settings.phones?.[1] || '01120296310';
  return {
    title: 'الملامح الطبيعية لقارتي آسيا وأوروبا',
    subject: 'الدراسات الاجتماعية',
    grade: 'الصف الثاني الإعدادي',
    stage: 'المرحلة الإعدادية',
    term: 'الترم الأول 2026 / 2027',
    teacherName,
    teacherSubtitle: 'معلم الدراسات الاجتماعية',
    phonePrimary,
    phoneSecondary,
    themeId: 'royal_navy_gold',
    includeAnswerKey: true,
    pages: [
      {
        id: 'sample_p1',
        pageNumber: 1,
        layoutType: 'infographic_split',
        ribbonTitle: 'الوحدة الأولى',
        heroTitle: 'الملامح الطبيعية لقارتي آسيا وأوروبا',
        lessonBadge: 'الدرس الأول',
        lessonSubtitle: 'موقع ومظاهر سطح قارتي آسيا وأوروبا',
        gradeBadge: 'الصف الثاني الإعدادي',
        termBadge: 'الترم الأول 2026 / 2027',
        subjectTag: 'الدراسات الاجتماعية',
        stampText: 'مراجعة شاملة للامتحان',
        footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
        sections: [
          {
            id: 'sample_sec1',
            title: 'أولاً: الموقع الجغرافي والفلكي والمساحة',
            colorTheme: 'navy',
            illustrationKey: 'map',
            layoutVariant: 'split_columns',
            comparisonColumns: [
              {
                title: 'قارة آسيا',
                subtitle: 'أكبر قارات العالم (44.2 مليون كم²)',
                bullets: [
                  'الموقع الفلكي: بين 10° جنوباً و81° شمالاً، و26° شرقاً و170° غرباً.',
                  'شمالاً: المحيط القطبي الشمالي · شرقاً: المحيط الهادي.',
                  'جنوباً: المحيط الهندي · غرباً: أوروبا والبحر المتوسط والبحر الأحمر.',
                  'تضم أكبر بحر مغلق (بحر قزوين) وتكثر بها أشباه الجزر والجزر.',
                ],
              },
              {
                title: 'قارة أوروبا',
                subtitle: 'قارة صغيرة نسبياً (10.5 مليون كم²)',
                bullets: [
                  'الموقع الفلكي: بين 36° و71° شمالاً، و66° شرقاً و25° غرباً.',
                  'شمالاً: المحيط القطبي الشمالي · غرباً: المحيط الأطلسي.',
                  'جنوباً: البحر المتوسط · شرقاً: قارة آسيا (جبال أورال).',
                  'تتميز بكثرة التعاريج الساحلية وكثرة الجزر مما ساعد على الموانئ.',
                ],
              },
            ],
          },
          {
            id: 'sample_sec2',
            title: 'ثانياً: مظاهر السطح (التضاريس)',
            colorTheme: 'emerald',
            illustrationKey: 'mountains',
            layoutVariant: 'four_mini_cards',
            comparisonColumns: [
              {
                title: 'الجبال',
                bullets: ['في آسيا: طوروس وزاجروس والهيمالايا (قمة إيفرست).', 'في أوروبا: جبال الألب وجبال البرانس.'],
              },
              {
                title: 'الهضاب',
                bullets: ['في آسيا: هضبة التبت (سقف العالم) وهضبة الدكن.', 'في أوروبا: هضبة الميزيتا وفرنسا الوسطى.'],
              },
              {
                title: 'السهول الفيضية',
                bullets: ['آسيا: سهول سيبيريا والأنهار الكبرى.', 'أوروبا: السهل الأوروبي العظيم الخصب.'],
              },
              {
                title: 'الأهمية والممرات',
                bullets: ['التحكم في ممرات استراتيجية (هرمز - باب المندب - البوسفور).', 'تعرج السواحل الأوروبية دعم التجارة.'],
              },
            ],
          },
        ],
        highlightsTitle: 'أهم النقاط للحفظ',
        highlights: [
          'آسيا أكبر قارات العالم وتضم قمة إيفرست وبحر قزوين.',
          'تعرج سواحل أوروبا وكثرة الجزر ساعدا على إنشاء الموانئ الطبيعية.',
          'تمتد هضبة التبت وسط آسيا وتُعرف بسقف العالم.',
          'يمتد السهل الأوروبي العظيم من المحيط الأطلسي غرباً لجبال أورال شرقاً.',
        ],
        tricksTitle: 'تريكات وأسئلة امتحانات الوحدة الأولى',
        tricks: [
          {
            num: 1,
            q: 'بم تفسر: تُعرف قارة آسيا بقارة التناقضات؟',
            a: 'لأنها تجمع بين أعلى قمة (إيفرست) وأخفض نقطة (البحر الميت).',
          },
          {
            num: 2,
            q: 'ما العلاقة بين تضاريس أوروبا والنشاط التجاري؟',
            a: 'كثرة تعاريج السواحل والجزر ساعدت على إنشاء الموانئ الطبيعية وتنشيط التجارة.',
          },
          {
            num: 3,
            q: 'ماذا يحدث إذا: لم تتجمد أنهار سهول سيبيريا شتاءً؟',
            a: 'تظل صالحة للملاحة طوال العام وتزداد أهميتها الاقتصادية.',
          },
        ],
      },
      {
        id: 'sample_p2',
        pageNumber: 2,
        layoutType: 'cover',
        ribbonTitle: 'المراجعة النهائية',
        heroTitle: 'مراجعة ليلة الامتحان — الوحدة الأولى',
        lessonSubtitle: 'أهم النقاط والتعريفات والأسئلة المتوقعة',
        gradeBadge: 'الصف الثاني الإعدادي',
        termBadge: 'الترم الأول 2026 / 2027',
        subjectTag: 'الدراسات الاجتماعية',
        footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
        totalBookletPagesLabel: '20 صفحة',
        sections: [
          {
            id: 'sample_cov_idx',
            title: 'محتويات الوحدة الأولى',
            colorTheme: 'navy',
            layoutVariant: 'index_list',
            bullets: [
              { label: 'الدرس الأول', text: 'موقع ومظاهر سطح قارتي آسيا وأوروبا' },
              { label: 'الدرس الثاني', text: 'المعادن ومصادر الطاقة في قارتي آسيا وأوروبا' },
              { label: 'الدرس الثالث', text: 'السكان والكثافة السكانية في القارتين' },
              { label: 'الدرس الرابع', text: 'المناخ والأقاليم النباتية الطبيعية' },
              { label: 'الدرس الخامس', text: 'الموارد المائية والأنهار الكبرى' },
            ],
          },
        ],
        highlightsTitle: 'مميزات المذكرة',
        highlights: [
          'ملخص شامل ومركّز لجميع دروس الوحدة بأسلوب الخرائط الذهنية.',
          'جداول مقارنة واضحة وصور توضيحية مبسّطة.',
          'بنك أسئلة متنوعة وتريكات الامتحانات بالإجابات النموذجية.',
          'مراجعة شاملة جاهزة للطباعة والمذاكرة السريعة.',
        ],
      },
    ],
  };
}

export const PosterStudioView: React.FC<PosterStudioViewProps> = ({
  libraryItems,
  exams,
  settings,
  prefill,
  diplomaSources = [],
  diplomaExams = [],
  diplomaDepartments = [],
  diplomaCourses = [],
  lockedDepartmentId,
  defaultAudience = 'school',
  curriculumEntries = [],
  designCatalog = [],
  onClearPrefill,
  onRefresh,
  notify,
  initialStudioTab,
}) => {
  const [studioTab, setStudioTab] = useState<'studio' | 'archive'>(initialStudioTab || 'studio');
  useEffect(() => {
    if (initialStudioTab) setStudioTab(initialStudioTab);
  }, [initialStudioTab]);
  const [archiveGradeFilter, setArchiveGradeFilter] = useState<string>('');
  const [unifiedCurriculumModal, setUnifiedCurriculumModal] = useState<{
    grade: string;
    subject: string;
    stage: string;
    decks: PublishedPosterDeck[];
  } | null>(null);
  const unifiedBoardRef = useRef<HTMLDivElement | null>(null);
  const [exportingUnifiedPng, setExportingUnifiedPng] = useState(false);
  const [batchConverting, setBatchConverting] = useState(false);
  const [convertingItemId, setConvertingItemId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number; currentTitle: string } | null>(null);
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState<string[]>([]);
  const [mindMapOpen, setMindMapOpen] = useState(false);
  const [inputTab, setInputTab] = useState<'text' | 'file' | 'platform'>('text');
  const [mode, setMode] = useState<PosterMode>('auto');
  const [themeId, setThemeId] = useState<PosterThemeId>(
    defaultAudience === 'diploma' ? 'purple_pedagogy' : 'royal_navy_gold'
  );
  const [titleInput, setTitleInput] = useState('');
  const [stage, setStage] = useState<StageType>(
    defaultAudience === 'diploma'
      ? 'الدبلومة التربوية (التربوي)'
      : 'المرحلة الإعدادية'
  );
  const [grade, setGrade] = useState<string>(
    defaultAudience === 'diploma'
      ? 'الدبلومة التربوية العامة (نظام السنة الواحدة)'
      : 'الصف الثاني الإعدادي'
  );
  const [subject, setSubject] = useState<string>(
    defaultAudience === 'diploma' && diplomaCourses[0]?.name
      ? diplomaCourses[0].name
      : settings.subjects?.[0] || 'الدراسات الاجتماعية'
  );
  const [term, setTerm] = useState<string>('الترم الأول 2026 / 2027');
  const [teacherName, setTeacherName] = useState<string>(settings.teacherName || 'MR. Ahmed Aboo');
  const [teacherSubtitle, setTeacherSubtitle] = useState<string>(
    `معلم ${settings.subjects?.[0] || 'الدراسات الاجتماعية'}`
  );
  const [phonePrimary, setPhonePrimary] = useState<string>(settings.phones?.[0] || '01069128848');
  const [phoneSecondary, setPhoneSecondary] = useState<string>(settings.phones?.[1] || '01120296310');
  const [includeAnswerKey, setIncludeAnswerKey] = useState<boolean>(true);
  const [rawText, setRawText] = useState<string>('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedCurriculumId, setSelectedCurriculumId] = useState<string>('');
  const [selectedDiplomaSourceId, setSelectedDiplomaSourceId] = useState<string>('');
  const [selectedDiplomaExamId, setSelectedDiplomaExamId] = useState<string>('');
  const [activeAcademicYear, setActiveAcademicYear] = useState<string>('');
  const [activeSystem, setActiveSystem] = useState<string>('');
  const [activeCurriculumVersionId, setActiveCurriculumVersionId] = useState<number | undefined>(undefined);
  const [activeCurriculumSourceIds, setActiveCurriculumSourceIds] = useState<string[]>([]);
  const [activeDesignTemplateId, setActiveDesignTemplateId] = useState<string>('');

  const [blueprint, setBlueprint] = useState<PosterDeckBlueprint>(() => createSampleBlueprint(settings));
  const [isSamplePreview, setIsSamplePreview] = useState<boolean>(true);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [zoomScale, setZoomScale] = useState<number>(0.68);
  const [density, setDensity] = useState<PosterDensityMode>('balanced');
  const [fidelityMode, setFidelityMode] = useState<PosterFidelityMode>('light_rephrase');
  const [targetPagesMode, setTargetPagesMode] = useState<'auto' | 'custom'>('auto');
  const [customTargetPages, setCustomTargetPages] = useState<number>(6);
  const [pageSize, setPageSize] = useState<PosterPageSize>('a4_portrait');
  const [includeIllustrations, setIncludeIllustrations] = useState<boolean>(true);
  const [viewLayout, setViewLayout] = useState<'single' | 'all_pages'>('single');
  const [showAnswersInline, setShowAnswersInline] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);

  const [generating, setGenerating] = useState<boolean>(false);
  const [regeneratingPageIndex, setRegeneratingPageIndex] = useState<number | null>(null);
  const [repairModalOpen, setRepairModalOpen] = useState<boolean>(false);
  const [repairInstruction, setRepairInstruction] = useState<string>('');
  const [deletePageConfirmIndex, setDeletePageConfirmIndex] = useState<number | null>(null);
  const [pdfBookletOpen, setPdfBookletOpen] = useState<boolean>(false);
  const [exportingPng, setExportingPng] = useState<boolean>(false);
  const [exportingZip, setExportingZip] = useState<boolean>(false);
  const [savingToLibrary, setSavingToLibrary] = useState<boolean>(false);

  // Publishing & Published Posters Registry
  const [publishModalOpen, setPublishModalOpen] = useState<boolean>(false);
  const [pubAudience, setPubAudience] = useState<PosterTargetAudience>(defaultAudience);
  const [pubDepartmentId, setPubDepartmentId] = useState<string>(lockedDepartmentId || '');
  const [pubCourseId, setPubCourseId] = useState<string>('');
  const [pubUnit, setPubUnit] = useState<string>('');
  const [pubLesson, setPubLesson] = useState<string>('');
  const [publishing, setPublishing] = useState<boolean>(false);
  const [publishedDecks, setPublishedDecks] = useState<PublishedPosterDeck[]>([]);
  const [editingPublishedId, setEditingPublishedId] = useState<string | null>(null);

  // Post-Summary Editions, QR Code & Interactive Study Toolkit
  const [edition, setEdition] = useState<PosterEdition>('full');
  const [showQrCode, setShowQrCode] = useState<boolean>(true);
  const [qrTargetUrl, setQrTargetUrl] = useState<string>(() => `${getShareableAppOrigin()}/`);
  const [flashcardsOpen, setFlashcardsOpen] = useState<boolean>(false);
  const [quizOpen, setQuizOpen] = useState<boolean>(false);
  const [socialPackOpen, setSocialPackOpen] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [audioLoading, setAudioLoading] = useState<boolean>(false);
  const [studioAudioUrl, setStudioAudioUrl] = useState<string | null>(null);

  const exportRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    void fetchPublishedPosterDecks('all').then(setPublishedDecks);
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!prefill) return;
    setRawText(prefill.rawText);
    setTitleInput(prefill.title);
    setMode(prefill.mode);
    if (prefill.subject) {
      setSubject(prefill.subject);
      setTeacherSubtitle(`معلم ${prefill.subject}`);
    }
    if (prefill.stage && STAGES.includes(prefill.stage as StageType)) {
      setStage(prefill.stage as StageType);
    }
    if (prefill.grade) setGrade(prefill.grade);
    if (prefill.themeId) setThemeId(prefill.themeId);
    if (prefill.audience) setPubAudience(prefill.audience);
    if (prefill.departmentId) setPubDepartmentId(prefill.departmentId);
    if (prefill.courseId) setPubCourseId(prefill.courseId);
    if (prefill.academicYear) setActiveAcademicYear(prefill.academicYear);
    if (prefill.system) setActiveSystem(prefill.system);
    if (prefill.curriculumId) setSelectedCurriculumId(prefill.curriculumId);
    if (prefill.curriculumVersionId) setActiveCurriculumVersionId(prefill.curriculumVersionId);
    if (prefill.curriculumSourceIds) setActiveCurriculumSourceIds(prefill.curriculumSourceIds);
    if (prefill.designTemplateId) setActiveDesignTemplateId(prefill.designTemplateId);
    if (prefill.fidelityMode) setFidelityMode(prefill.fidelityMode);
    if (typeof prefill.includeIllustrations === 'boolean') setIncludeIllustrations(prefill.includeIllustrations);
    if (prefill.pageSize) setPageSize(prefill.pageSize);
    if (prefill.blueprint && prefill.blueprint.pages?.length > 0) {
      setBlueprint(prefill.blueprint);
      setThemeId(prefill.themeId || prefill.blueprint.themeId);
      if (prefill.blueprint.edition) setEdition(prefill.blueprint.edition);
      if (prefill.blueprint.pageSize) setPageSize(prefill.blueprint.pageSize);
      if (typeof prefill.blueprint.includeIllustrations === 'boolean') {
        setIncludeIllustrations(prefill.blueprint.includeIllustrations);
      }
      if (prefill.blueprint.fidelityMode) setFidelityMode(prefill.blueprint.fidelityMode);
      if (typeof prefill.blueprint.showQrCode === 'boolean') {
        setShowQrCode(prefill.blueprint.showQrCode);
      }
      if (prefill.blueprint.qrTargetUrl) setQrTargetUrl(prefill.blueprint.qrTargetUrl);
      setIsSamplePreview(false);
      setActivePageIndex(0);
      if (prefill.publishedDeckId) {
        setEditingPublishedId(prefill.publishedDeckId);
      }
      notify('success', `تم فتح بوستر "${prefill.title}" مباشرة في الاستوديو للتعديل أو التصدير.`);
    } else {
      notify('info', `تم استيراد "${prefill.title}" في استوديو البوسترات — اضغط "تصميم البوسترات الآن" للبدء.`);
    }
    setInputTab('text');
    onClearPrefill?.();
  }, [prefill, notify, onClearPrefill]);

  const approvedCurriculumPool = useMemo(
    () => curriculumEntries.filter((e) => e.approvedForOutputs),
    [curriculumEntries]
  );

  // Hierarchical Grade -> Subject/Curriculum Grouping for the Dedicated Archive
  const curriculumArchiveByGrade = useMemo(() => {
    const gradeMap = new Map<
      string,
      {
        grade: string;
        stage: string;
        totalDecks: number;
        totalPages: number;
        curriculums: Map<
          string,
          {
            subject: string;
            stage: string;
            decks: PublishedPosterDeck[];
            totalPages: number;
          }
        >;
      }
    >();

    publishedDecks.forEach((deck) => {
      const gName = (deck.grade || 'غير مصنف').trim();
      const sName = (deck.subject || 'مادة عامة').trim();
      const stName = (deck.stage || '').trim();
      const pCount = deck.pageCount || deck.blueprint?.pages?.length || 1;

      if (!gradeMap.has(gName)) {
        gradeMap.set(gName, {
          grade: gName,
          stage: stName,
          totalDecks: 0,
          totalPages: 0,
          curriculums: new Map(),
        });
      }
      const gGroup = gradeMap.get(gName)!;
      gGroup.totalDecks += 1;
      gGroup.totalPages += pCount;

      if (!gGroup.curriculums.has(sName)) {
        gGroup.curriculums.set(sName, {
          subject: sName,
          stage: stName,
          decks: [],
          totalPages: 0,
        });
      }
      const curGroup = gGroup.curriculums.get(sName)!;
      curGroup.decks.push(deck);
      curGroup.totalPages += pCount;
    });

    return Array.from(gradeMap.values()).map((g) => ({
      ...g,
      curriculumsList: Array.from(g.curriculums.values()).map((c) => ({
        ...c,
        decks: [...c.decks].sort((a, b) =>
          String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
        ),
      })),
    }));
  }, [publishedDecks]);

  const handleLoadCurriculumEntry = (entryId: string) => {
    setSelectedCurriculumId(entryId);
    const found = approvedCurriculumPool.find((e) => e.id === entryId);
    if (!found) return;
    setTitleInput(`${found.lesson} — ${found.unit}`);
    setRawText(`${found.unit}: ${found.lesson}\n\n${found.summary}\n\n${found.extractedText}`);
    setSubject(found.subject);
    setTeacherSubtitle(`معلم ${found.subject} (${found.educationSystem})`);
    setGrade(found.grade);
    if (found.stage && STAGES.includes(found.stage as StageType)) {
      setStage(found.stage as StageType);
    }
    setTerm(`${found.term} ${found.academicYear}`);
    setPubUnit(found.unit);
    setPubLesson(found.lesson);
    setActiveAcademicYear(found.academicYear);
    setActiveSystem(found.educationSystem);
    setActiveCurriculumVersionId(found.activeVersionNumber);
    setActiveCurriculumSourceIds((found.sources || []).map((s) => s.id));
    setMode('infographic_split');
    notify('success', `تم استيراد الدرس المعتمد "${found.lesson}" (v${found.activeVersionNumber}) مع ربط مصادره.`);
  };

  const handleMergeSelectedCurriculums = (entriesToMerge: CurriculumEntry[]) => {
    if (entriesToMerge.length === 0) {
      notify('info', 'حدد درساً واحداً على الأقل من القائمة للدمج.');
      return;
    }
    const first = entriesToMerge[0];
    const combinedSections = entriesToMerge.map(
      (e, idx) =>
        `=== المحور ${idx + 1}: ${e.unit} — ${e.lesson} ===\n${e.summary ? `${e.summary}\n\n` : ''}${e.extractedText}`
    );
    setTitleInput(
      entriesToMerge.length > 1
        ? `المنهج الشامل — ${first.subject} (${entriesToMerge.length} دروس)`
        : `${first.lesson} — ${first.unit}`
    );
    setRawText(combinedSections.join('\n\n'));
    setSubject(first.subject);
    setTeacherSubtitle(`معلم ${first.subject} (${first.educationSystem})`);
    setGrade(first.grade);
    if (first.stage && STAGES.includes(first.stage as StageType)) {
      setStage(first.stage as StageType);
    }
    setTerm(`${first.term} ${first.academicYear}`);
    setPubUnit(entriesToMerge.map((e) => e.unit).filter(Boolean).slice(0, 3).join(' + '));
    setPubLesson(`دمج ${entriesToMerge.length} دروس`);
    setActiveAcademicYear(first.academicYear);
    setActiveSystem(first.educationSystem);
    setActiveCurriculumSourceIds(entriesToMerge.flatMap((e) => (e.sources || []).map((s) => s.id)));
    setMode('infographic_split');
    setDensity('dense');
    notify('success', `تم تجميع ${entriesToMerge.length} دروس من المنهج بالكامل في مساحة التصميم لإنشاء إنفوجرافيك شامل بدون اختصار.`);
  };

  const activePage: PosterPage | undefined = blueprint.pages[activePageIndex] || blueprint.pages[0];
  const activeCanvasDims = getPosterCanvasDimensions(blueprint.pageSize || pageSize);

  const resolvedCatalogMatch = useMemo(() => {
    const outType =
      mode === 'final_revision'
        ? 'final_revision'
        : mode === 'lesson_cards'
        ? 'lesson_explanation'
        : mode === 'exam_sheet'
        ? 'exam'
        : 'infographic';
    return selectTemplateForTask(designCatalog, {
      outputType: outType,
      stage,
      system: activeSystem,
      subject,
      explicitTemplateId: activeDesignTemplateId || undefined,
    });
  }, [designCatalog, mode, stage, activeSystem, subject, activeDesignTemplateId]);

  const subjectOptions = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...(settings.subjects || []),
        ...SUBJECTS,
        ...diplomaCourses.map((c) => c.name),
      ])
    );
    return merged;
  }, [settings.subjects, diplomaCourses]);

  const handleLoadLibraryItem = (itemId: string) => {
    setSelectedLibraryId(itemId);
    const found = libraryItems.find((i) => i.id === itemId);
    if (!found) return;
    setTitleInput(found.title);
    setRawText(found.extractedText || '');
    if (found.subject) {
      setSubject(found.subject);
      setTeacherSubtitle(`معلم ${found.subject}`);
    }
    if (found.grade) setGrade(found.grade);
    if (found.stage && STAGES.includes(found.stage as StageType)) {
      setStage(found.stage as StageType);
    }
    if (found.contentType === 'مراجعة') setMode('final_revision');
    else if (found.contentType === 'ملخص') setMode('infographic_split');
    notify('success', `تم تحميل نص "${found.title}" بنجاح.`);
  };

  const handleLoadExam = (examId: string) => {
    setSelectedExamId(examId);
    const found = exams.find((e) => e.id === examId);
    if (!found) return;
    setTitleInput(found.title);
    setSubject(found.subject);
    setTeacherSubtitle(`معلم ${found.subject}`);
    setGrade(found.grade);
    if (found.stage && STAGES.includes(found.stage as StageType)) {
      setStage(found.stage as StageType);
    }
    setMode('exam_sheet');
    const lines = found.questions.map((q, idx) => {
      const opts = (q.options || [])
        .map((o, oIdx) => `   ${['أ', 'ب', 'ج', 'د'][oIdx] || oIdx + 1}) ${o}`)
        .join('\n');
      const ans = q.correctAnswer ? `\n   الإجابة: ${q.correctAnswer}` : '';
      return `${idx + 1}. ${q.prompt}${opts ? `\n${opts}` : ''}${ans}`;
    });
    setRawText(lines.join('\n\n'));
    notify('success', `تم استيراد أسئلة امتحان "${found.title}" (${found.questions.length} سؤالاً).`);
  };

  const handleLoadDiplomaSource = (srcId: string) => {
    setSelectedDiplomaSourceId(srcId);
    const found = diplomaSources.find((s) => s.id === srcId);
    if (!found) return;
    setTitleInput(found.title);
    setRawText(found.extractedText || found.summary || '');
    if (found.courseName) {
      setSubject(found.courseName);
      setTeacherSubtitle(`مقرر ${found.courseName} — الدبلومة التربوية`);
    }
    setGrade('الدبلومة التربوية');
    if (found.departmentId) setPubDepartmentId(found.departmentId);
    if (found.courseId) setPubCourseId(found.courseId);
    setPubAudience('diploma');
    setMode(found.docCategory === 'revision' ? 'final_revision' : 'infographic_split');
    notify('success', `تم تحميل مصدر الدبلومة "${found.title}" بنجاح.`);
  };

  const handleLoadDiplomaExam = (examId: string) => {
    setSelectedDiplomaExamId(examId);
    const found = diplomaExams.find((e) => e.id === examId);
    if (!found) return;
    setTitleInput(found.title);
    setSubject(found.courseName);
    setTeacherSubtitle(`اختبار ${found.courseName} — الدبلومة التربوية`);
    setGrade('الدبلومة التربوية');
    if (found.departmentId) setPubDepartmentId(found.departmentId);
    if (found.courseId) setPubCourseId(found.courseId);
    setPubAudience('diploma');
    setMode('exam_sheet');
    const lines = found.questions.map((q, idx) => {
      const opts = (q.options || [])
        .map((o, oIdx) => `   ${['أ', 'ب', 'ج', 'د'][oIdx] || oIdx + 1}) ${o}`)
        .join('\n');
      const ans =
        Array.isArray(q.options) && typeof q.correctIndex === 'number'
          ? `\n   الإجابة: ${q.options[q.correctIndex] || ''}`
          : q.correctAnswer
          ? `\n   الإجابة: ${q.correctAnswer}`
          : '';
      return `${idx + 1}. ${q.prompt}${opts ? `\n${opts}` : ''}${ans}`;
    });
    setRawText(lines.join('\n\n'));
    notify('success', `تم استيراد امتحان الدبلومة "${found.title}" (${found.questions.length} سؤالاً).`);
  };

  const handlePublishPosterDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      const now = new Date().toISOString();
      const targetStudents = pubAudience === 'school' || pubAudience === 'both' || pubAudience === 'all';
      const targetDiploma = pubAudience === 'diploma' || pubAudience === 'both' || pubAudience === 'all';
      const deck: PublishedPosterDeck = {
        id: editingPublishedId || makeId('poster'),
        title: (titleInput.trim() || blueprint.title || 'بوستر تعليمي').slice(0, 200),
        subject: blueprint.subject || subject || 'عام',
        stage: blueprint.stage || stage || 'الكل',
        grade: blueprint.grade || grade || 'الكل',
        term: blueprint.term || term || '',
        unit: pubUnit.trim() || undefined,
        lesson: pubLesson.trim() || undefined,
        audience: pubAudience,
        departmentId: pubDepartmentId || undefined,
        courseId: pubCourseId || undefined,
        sharedWithStudents: targetStudents,
        sharedWithDiploma: targetDiploma,
        ...(activeAcademicYear ? { academicYear: activeAcademicYear } : {}),
        ...(activeSystem ? { system: activeSystem } : {}),
        ...(selectedCurriculumId ? { curriculumId: selectedCurriculumId } : {}),
        ...(activeCurriculumVersionId ? { curriculumVersionId: activeCurriculumVersionId } : {}),
        ...(activeCurriculumSourceIds.length > 0 ? { curriculumSourceIds: activeCurriculumSourceIds } : {}),
        ...(activeDesignTemplateId ? { designTemplateId: activeDesignTemplateId } : {}),
        blueprint: {
          ...blueprint,
          teacherName,
          teacherSubtitle,
          phonePrimary,
          phoneSecondary,
          themeId,
          edition,
          showQrCode,
          qrTargetUrl,
        },
        pageCount: blueprint.pages.length,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await savePublishedPosterDeck(deck);
      setPublishedDecks((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      setEditingPublishedId(saved.id);
      setPublishModalOpen(false);
      notify(
        'success',
        `تم نشر "${saved.title}" (${saved.pageCount} صفحة) مباشرة للطلاب بنجاح!`
      );
    } catch (err) {
      console.error('Publish poster failed:', err);
      notify('error', 'تعذر نشر البوستر على السحابة. تأكد من الصلاحيات والاتصال.');
    } finally {
      setPublishing(false);
    }
  };

  // Identify ALL existing/old & new library items eligible for complete stacked infographic conversion
  const normalizeMatchKey = (s?: string) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const convertibleLibraryItems = useMemo(
    () => libraryItems.filter((it) => (it.extractedText || '').trim().length >= 30),
    [libraryItems]
  );
  const isLibraryItemConverted = (item: LibraryItem): boolean => {
    const tKey = normalizeMatchKey(item.title);
    return publishedDecks.some(
      (d) =>
        (item.curriculumId && d.curriculumId === item.curriculumId) ||
        normalizeMatchKey(d.title) === tKey ||
        normalizeMatchKey(d.title).includes(tKey) ||
        (tKey.length >= 6 && tKey.includes(normalizeMatchKey(d.title)))
    );
  };
  const unconvertedLibraryItems = useMemo(
    () => convertibleLibraryItems.filter((it) => !isLibraryItemConverted(it)),
    [convertibleLibraryItems, publishedDecks]
  );

  const convertSingleLibraryItemToDeck = async (item: LibraryItem): Promise<PublishedPosterDeck | null> => {
    const authHeader = await getAuthHeader();
    const resp = await fetch('/api/poster-studio/compose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({
        text: item.extractedText.trim(),
        mode: 'auto',
        title: item.title,
        subject: item.subject || subject || 'عام',
        grade: item.grade || grade || 'الكل',
        stage: item.stage || stage || 'المرحلة الإعدادية',
        term: term || 'الترم الأول 2026 / 2027',
        teacherName,
        teacherSubtitle,
        phonePrimary,
        phoneSecondary,
        themeId,
        includeAnswerKey: true,
        density: 'balanced',
        fidelityMode: 'strict_original',
        targetPages: 0, // zero truncation across full text
        pageSize: 'a4_portrait',
        includeIllustrations: true,
      }),
    });
    const raw = await resp.text();
    let data: { blueprint?: PosterDeckBlueprint; error?: string } = {};
    try {
      data = JSON.parse(raw) as { blueprint?: PosterDeckBlueprint; error?: string };
    } catch {
      return null;
    }
    if (!resp.ok || !data.blueprint) return null;

    const now = new Date().toISOString();
    const deck: PublishedPosterDeck = {
      id: makeId('poster'),
      title: item.title.slice(0, 200),
      subject: item.subject || subject || 'عام',
      stage: item.stage || stage || 'المرحلة الإعدادية',
      grade: item.grade || grade || 'الكل',
      term: term || '',
      unit: item.unit || undefined,
      lesson: item.lesson || undefined,
      audience: 'school',
      sharedWithStudents: true,
      sharedWithDiploma: false,
      ...(item.academicYear ? { academicYear: item.academicYear } : {}),
      ...(item.system ? { system: item.system } : {}),
      ...(item.curriculumId ? { curriculumId: item.curriculumId } : {}),
      blueprint: {
        ...data.blueprint,
        teacherName,
        teacherSubtitle,
        phonePrimary,
        phoneSecondary,
        themeId,
        edition,
        showQrCode,
        qrTargetUrl,
      },
      pageCount: data.blueprint.pages.length,
      createdAt: now,
      updatedAt: now,
    };
    const saved = await savePublishedPosterDeck(deck);
    setPublishedDecks((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
    return saved;
  };

  const handleConvertOneLibraryItem = async (item: LibraryItem) => {
    if (convertingItemId || batchConverting) return;
    setConvertingItemId(item.id);
    try {
      const saved = await convertSingleLibraryItemToDeck(item);
      if (saved) {
        notify('success', `تم تحويل "${item.title}" بالكامل (${saved.pageCount} صفحة بدون اختصار) وإضافته تحت باقي المذكرات!`);
      } else {
        notify('error', `تعذر تحويل "${item.title}" حالياً — يمكنك فتحه في الاستوديو للمراجعة.`);
      }
    } catch {
      notify('error', `حدث خطأ أثناء تحويل "${item.title}".`);
    } finally {
      setConvertingItemId(null);
    }
  };

  const handleBatchConvertAllUnconverted = async () => {
    if (batchConverting || unconvertedLibraryItems.length === 0) return;
    setBatchConverting(true);
    let successCount = 0;
    const targets = [...unconvertedLibraryItems];
    try {
      for (let i = 0; i < targets.length; i++) {
        const it = targets[i];
        setBatchProgress({ done: i, total: targets.length, currentTitle: it.title });
        const saved = await convertSingleLibraryItemToDeck(it);
        if (saved) successCount++;
      }
      setBatchProgress({ done: targets.length, total: targets.length, currentTitle: '' });
      notify(
        successCount > 0 ? 'success' : 'error',
        successCount > 0
          ? `تم تحويل ${successCount} من أصل ${targets.length} مذكرة قديمة/جديدة كاملة بدون اختصار ونشرها جميعاً في مكانها المخصص!`
          : 'تعذر تحويل المذكرات تلقائياً الآن — يرجى المحاولة لاحقاً.'
      );
    } finally {
      setBatchConverting(false);
      setTimeout(() => setBatchProgress(null), 2500);
    }
  };

  const handleComposePosters = async () => {
    const hasFile = inputTab === 'file' && Boolean(uploadedFile);
    const cleanText = rawText.trim();
    if (!hasFile && cleanText.length < 15) {
      notify('error', 'يرجى كتابة أو لصق النص التعليمي / الامتحان أولاً، أو اختيار ملف PDF / Word.');
      return;
    }

    const matchedTpl = resolvedCatalogMatch.template;
    const requestedPagesVal = targetPagesMode === 'custom' ? Math.max(1, Number(customTargetPages) || 1) : 0;

    setGenerating(true);
    try {
      const authHeader = await getAuthHeader();
      let resp: Response;
      if (hasFile && uploadedFile) {
        const fd = new FormData();
        fd.append('file', uploadedFile);
        fd.append('text', cleanText);
        fd.append('mode', mode);
        fd.append('title', titleInput.trim());
        fd.append('subject', subject);
        fd.append('grade', grade);
        fd.append('stage', stage);
        fd.append('term', term);
        fd.append('teacherName', teacherName);
        fd.append('teacherSubtitle', teacherSubtitle);
        fd.append('phonePrimary', phonePrimary);
        fd.append('phoneSecondary', phoneSecondary);
        fd.append('themeId', themeId);
        fd.append('includeAnswerKey', String(includeAnswerKey));
        fd.append('density', density);
        fd.append('fidelityMode', fidelityMode);
        fd.append('targetPages', String(requestedPagesVal));
        fd.append('pageSize', pageSize);
        fd.append('includeIllustrations', String(includeIllustrations));
        fd.append('catalogTemplateId', matchedTpl.id);
        fd.append('catalogTemplateName', matchedTpl.name);
        fd.append('templatePromptInstructions', matchedTpl.promptInstructions || '');
        resp = await fetch('/api/poster-studio/compose', {
          method: 'POST',
          headers: { ...authHeader },
          body: fd,
        });
      } else {
        resp = await fetch('/api/poster-studio/compose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeader },
          body: JSON.stringify({
            text: cleanText,
            mode,
            title: titleInput.trim(),
            subject,
            grade,
            stage,
            term,
            teacherName,
            teacherSubtitle,
            phonePrimary,
            phoneSecondary,
            themeId,
            includeAnswerKey,
            density,
            fidelityMode,
            targetPages: requestedPagesVal,
            pageSize,
            includeIllustrations,
            catalogTemplateId: matchedTpl.id,
            catalogTemplateName: matchedTpl.name,
            templatePromptInstructions: matchedTpl.promptInstructions || '',
          }),
        });
      }

      const rawBody = await resp.text();
      let data: { blueprint?: PosterDeckBlueprint; error?: string } = {};
      try {
        data = JSON.parse(rawBody) as { blueprint?: PosterDeckBlueprint; error?: string };
      } catch {
        data = {
          error: !resp.ok
            ? `تعذر قراءة استجابة الخادم (HTTP ${resp.status}). تأكد أن الملف أقل من 50 ميجابايت.`
            : undefined,
        };
      }
      if (!resp.ok || !data.blueprint) {
        notify('error', data.error || 'تعذر توليد البوسترات المصوّرة.');
        return;
      }

      setBlueprint(data.blueprint);
      if (data.blueprint.pageSize) setPageSize(data.blueprint.pageSize);
      if (typeof data.blueprint.includeIllustrations === 'boolean') {
        setIncludeIllustrations(data.blueprint.includeIllustrations);
      }
      setIsSamplePreview(false);
      setActivePageIndex(0);
      const audit = data.blueprint.auditReport;
      if (audit?.targetPageShortfallWarning) {
        notify('info', audit.targetPageShortfallWarning);
      } else {
        notify(
          'success',
          `تم تصميم ${data.blueprint.pages.length} ${data.blueprint.pages.length === 1 ? 'بوستر' : 'بوسترات'} احترافية (نسبة تغطية المحتوى ${audit?.distributionRatioPct ?? 100}%).`
        );
      }
    } catch {
      notify('error', 'تعذر الاتصال بالخادم لتصميم البوسترات.');
    } finally {
      setGenerating(false);
    }
  };

  const handleThemeLiveChange = (nextTheme: PosterThemeId) => {
    setThemeId(nextTheme);
    setBlueprint((prev) => ({
      ...prev,
      themeId: nextTheme,
      teacherName,
      teacherSubtitle,
      phonePrimary,
      phoneSecondary,
    }));
  };

  const syncBrandToBlueprint = () => {
    setBlueprint((prev) => ({
      ...prev,
      teacherName,
      teacherSubtitle,
      phonePrimary,
      phoneSecondary,
      themeId,
      pageSize,
      includeIllustrations,
    }));
  };

  const renumberPages = (pages: PosterPage[]): PosterPage[] =>
    pages.map((p, idx) => ({
      ...p,
      pageNumber: idx + 1,
      totalBookletPagesLabel: `${pages.length} صفحة`,
    }));

  const updateActivePage = (updater: (page: PosterPage) => PosterPage) => {
    setBlueprint((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === activePageIndex ? updater(p) : p)),
    }));
  };

  const handleMoveActivePage = (direction: -1 | 1) => {
    const targetIdx = activePageIndex + direction;
    if (targetIdx < 0 || targetIdx >= blueprint.pages.length) return;
    setBlueprint((prev) => {
      const next = [...prev.pages];
      const [moved] = next.splice(activePageIndex, 1);
      next.splice(targetIdx, 0, moved);
      return {
        ...prev,
        pages: renumberPages(next),
      };
    });
    setActivePageIndex(targetIdx);
    notify('info', `تم نقل الصفحة إلى الترتيب رقم ${targetIdx + 1}.`);
  };

  const handleAddBlankPage = () => {
    const newPageNum = blueprint.pages.length + 1;
    const blankPage: PosterPage = {
      id: makeId('page'),
      pageNumber: newPageNum,
      layoutType: 'infographic_split',
      ribbonTitle: blueprint.title || titleInput || subject,
      heroTitle: `محور إضافي — صفحة ${newPageNum}`,
      lessonBadge: `صفحة مضافة (${newPageNum})`,
      lessonSubtitle: 'أضف المحتوى أو الجداول والتعريفات المطلوبة هنا',
      gradeBadge: blueprint.grade || grade,
      termBadge: blueprint.term || term,
      subjectTag: blueprint.subject || subject,
      stampText: 'ملخص شامل للمادة',
      sections: [
        {
          id: makeId('sec'),
          title: 'قسم جديد',
          colorTheme: 'navy',
          illustrationKey: 'books',
          layoutVariant: 'scene_bullets',
          bullets: [{ label: 'نقطة رئيسية', text: 'اكتب الشرح أو الملاحظات هنا عبر محرر النصوص المباشر.' }],
        },
      ],
      highlightsTitle: 'أهم النقاط للحفظ',
      highlights: ['معلومة أساسية للحفظ والمراجعة السريعة'],
      footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    };
    const insertAt = Math.min(blueprint.pages.length, activePageIndex + 1);
    setBlueprint((prev) => {
      const next = [...prev.pages];
      next.splice(insertAt, 0, blankPage);
      return {
        ...prev,
        pages: renumberPages(next),
      };
    });
    setActivePageIndex(insertAt);
    setEditorOpen(true);
    setIsSamplePreview(false);
    notify('success', `تمت إضافة صفحة جديدة في الترتيب ${insertAt + 1} وفتح محرر النصوص.`);
  };

  const handleConfirmDeletePage = () => {
    if (deletePageConfirmIndex === null || blueprint.pages.length <= 1) {
      setDeletePageConfirmIndex(null);
      return;
    }
    const delIdx = deletePageConfirmIndex;
    setBlueprint((prev) => {
      const next = prev.pages.filter((_, idx) => idx !== delIdx);
      return {
        ...prev,
        pages: renumberPages(next),
      };
    });
    setActivePageIndex((prevIdx) => Math.max(0, Math.min(prevIdx, blueprint.pages.length - 2)));
    setDeletePageConfirmIndex(null);
    notify('info', 'تم حذف الصفحة وإعادة ترقيم الصفحات المتبقية تلقائياً.');
  };

  const handleRegenerateActivePage = async (customRepairNote?: string) => {
    if (!activePage) return;
    setRegeneratingPageIndex(activePageIndex);
    setRepairModalOpen(false);
    try {
      const authHeader = await getAuthHeader();
      const neighborTitles = blueprint.pages
        .filter((_, idx) => idx !== activePageIndex)
        .map((p) => p.lessonSubtitle || p.heroTitle || p.ribbonTitle)
        .filter(Boolean)
        .slice(0, 8);
      const resp = await fetch('/api/poster-studio/regenerate-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          targetPage: activePage,
          deckTitle: blueprint.title || titleInput || subject,
          subject: blueprint.subject || subject,
          grade: blueprint.grade || grade,
          term: blueprint.term || term,
          teacherName,
          neighborTitles,
          repairInstruction: customRepairNote?.trim() || undefined,
          fidelityMode,
          includeIllustrations,
          templatePromptInstructions: resolvedCatalogMatch.template.promptInstructions || '',
        }),
      });
      const data = await safeParseJsonResponse<{ page?: PosterPage; error?: string }>(resp);
      if (!resp.ok || !data.page) {
        notify('error', formatUserError(data.error, 'تعذر إعادة إنشاء هذه الصفحة.'));
        return;
      }
      setBlueprint((prev) => ({
        ...prev,
        pages: renumberPages(
          prev.pages.map((p, idx) => (idx === activePageIndex ? data.page! : p))
        ),
      }));
      setRepairInstruction('');
      notify('success', `تمت إعادة بناء وتحسين الصفحة ${activePage.pageNumber} بنجاح دون المساس ببقية الصفحات.`);
    } catch {
      notify('error', 'تعذر الاتصال بالخادم لإعادة إنشاء الصفحة.');
    } finally {
      setRegeneratingPageIndex(null);
    }
  };

  const toggleAudioNarration = async () => {
    if (isSpeaking) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
      return;
    }
    if (studioAudioUrl) {
      setStudioAudioUrl(null);
      return;
    }
    const script = buildAudioNarrationScript(blueprint);
    if (!script) return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setAudioLoading(true);
    const res = await requestTtsRecapAudio({
      text: script,
      title: blueprint.title,
      getAuthHeader,
    });
    setAudioLoading(false);

    if (!res.fallbackSpeech && res.audioUrl) {
      setStudioAudioUrl(res.audioUrl);
      notify('success', 'تم توليد الشرح الصوتي بالذكاء الاصطناعي بنجاح!');
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('error', 'المتصفح الحالي لا يدعم القراءة الصوتية التلقائية.');
      return;
    }
    const utter = new SpeechSynthesisUtterance(res.spokenText);
    utter.lang = 'ar-EG';
    utter.rate = 0.96;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const socialShareCaption = useMemo(() => {
    const firstPage = blueprint.pages[0];
    const highlightsList = (firstPage?.highlights || []).slice(0, 3);
    const tricksList = (firstPage?.tricks || []).slice(0, 2);
    const lines: string[] = [
      `📌 ${blueprint.title || 'ملخص تعليمي مصوّر'}`,
      `🎓 ${blueprint.subject} — ${blueprint.grade}${blueprint.term ? ` (${blueprint.term})` : ''}`,
      '',
    ];
    if (highlightsList.length > 0) {
      lines.push('✨ أهم النقاط للحفظ:');
      highlightsList.forEach((h) => lines.push(`✅ ${h}`));
      lines.push('');
    }
    if (tricksList.length > 0) {
      lines.push('⚡ تريكات امتحان متوقعة:');
      tricksList.forEach((t) => lines.push(`🔹 ${t.q} ⬅️ ${t.a}`));
      lines.push('');
    }
    lines.push(
      `👨‍🏫 إعداد: ${teacherName}${phonePrimary ? ` · للتواصل: ${phonePrimary}` : ''}`,
      `🔗 رابط المنصة والاختبارات التفاعلية: ${qrTargetUrl || getShareableAppOrigin()}`
    );
    const tagSubject = (blueprint.subject || 'تعليم').replace(/\s+/g, '_');
    const tagGrade = (blueprint.grade || 'مصر').replace(/\s+/g, '_');
    lines.push(`#مستر_أحمد_أبو #${tagSubject} #${tagGrade} #ملخصات_ثانوي #امتحانات_مصر`);
    return lines.join('\n');
  }, [blueprint, teacherName, phonePrimary, qrTargetUrl]);

  const handleExportCurrentPng = async () => {
    if (!activePage) return;
    const node = exportRefs.current[activePage.id];
    if (!node) {
      notify('error', 'تعذر تجهيز لوحة التصدير. أعد المحاولة.');
      return;
    }
    setExportingPng(true);
    try {
      const dims = getPosterCanvasDimensions(blueprint.pageSize || pageSize);
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        width: dims.width,
      });
      const link = document.createElement('a');
      link.download = `${(blueprint.title || 'poster').replace(/[^\w\u0600-\u06FF-]+/g, '_')}_p${activePage.pageNumber}.png`;
      link.href = dataUrl;
      link.click();
      notify('success', `تم تنزيل الصفحة ${activePage.pageNumber} بصيغة PNG فائقة الدقة.`);
    } catch (err) {
      console.error('PNG export failed:', err);
      notify('error', 'حدث خطأ أثناء تحويل البوستر إلى صورة PNG.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleExportAllZip = async () => {
    if (blueprint.pages.length === 0) return;
    setExportingZip(true);
    try {
      const zip = new JSZip();
      const folderName = (blueprint.title || 'mr_aboo_posters').replace(/[^\w\u0600-\u06FF-]+/g, '_');
      const dims = getPosterCanvasDimensions(blueprint.pageSize || pageSize);
      const failedPages: number[] = [];
      for (const p of blueprint.pages) {
        const node = exportRefs.current[p.id];
        if (!node) {
          failedPages.push(p.pageNumber);
          continue;
        }
        let dataUrl = '';
        for (const ratio of [2, 1.4, 1]) {
          try {
            dataUrl = await toPng(node, {
              pixelRatio: ratio,
              cacheBust: true,
              width: dims.width,
            });
            if (dataUrl) break;
          } catch {
            // retry lower pixelRatio
          }
        }
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          zip.file(`${folderName}_page_${String(p.pageNumber).padStart(2, '0')}.png`, base64, {
            base64: true,
          });
        } else {
          failedPages.push(p.pageNumber);
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${folderName}_posters.zip`;
      a.click();
      URL.revokeObjectURL(url);
      if (failedPages.length > 0) {
        notify('info', `تم تصدير ${blueprint.pages.length - failedPages.length} من ${blueprint.pages.length} صفحة (تعذرت الصفحات: ${failedPages.join(', ')}).`);
      } else {
        notify('success', `تم تصدير كامل البوسترات (${blueprint.pages.length} من ${blueprint.pages.length}) في ملف ZIP واحد بنجاح!`);
      }
    } catch (err) {
      console.error('ZIP export failed:', err);
      notify('error', 'حدث خطأ أثناء إنشاء أرشيف الصور ZIP.');
    } finally {
      setExportingZip(false);
    }
  };

  const handlePrintAllPages = () => {
    document.body.setAttribute('data-poster-printing', 'true');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.removeAttribute('data-poster-printing');
      }, 600);
    }, 120);
  };

  const handleSaveToLibrary = async () => {
    setSavingToLibrary(true);
    try {
      const summaryLines: string[] = [
        `# ${blueprint.title}`,
        `${blueprint.subject} | ${blueprint.grade} | ${blueprint.term}`,
        `إعداد: ${blueprint.teacherName}`,
        '',
      ];
      blueprint.pages.forEach((p) => {
        summaryLines.push(`## صفحة ${p.pageNumber}: ${p.ribbonTitle} — ${p.heroTitle}`);
        if (p.lessonSubtitle) summaryLines.push(`> ${p.lessonSubtitle}`);
        p.sections.forEach((sec) => {
          summaryLines.push(`### ${sec.title}`);
          sec.bullets?.forEach((b) => summaryLines.push(`- ${b.label ? `${b.label}: ` : ''}${b.text}`));
          sec.comparisonColumns?.forEach((c) => {
            summaryLines.push(`- **${c.title}**`);
            c.bullets.forEach((cb) => summaryLines.push(`  * ${cb}`));
          });
          sec.questions?.forEach((q) => {
            summaryLines.push(`${q.num}. ${q.prompt}`);
            if (q.options?.length) summaryLines.push(`   الخيارات: ${q.options.join(' | ')}`);
            if (q.answer) summaryLines.push(`   الإجابة: ${q.answer}`);
          });
        });
        if (p.highlights?.length) {
          summaryLines.push(`**${p.highlightsTitle || 'أهم النقاط'}:**`);
          p.highlights.forEach((h) => summaryLines.push(`✓ ${h}`));
        }
        if (p.tricks?.length) {
          summaryLines.push(`**${p.tricksTitle || 'تريكات الامتحان'}:**`);
          p.tricks.forEach((t) => summaryLines.push(`${t.num}. ${t.q} — ${t.a}`));
        }
        summaryLines.push('');
      });

      await saveLibraryItem({
        id: makeId('lib'),
        title: `${blueprint.title} (بوسترات مصوّرة)`,
        stage: blueprint.stage || stage,
        grade: blueprint.grade || grade,
        system: activeSystem || 'التربية والتعليم',
        subject: blueprint.subject || subject,
        contentType: mode === 'exam_sheet' ? 'مراجعة' : 'ملخص',
        folder: 'البوسترات والانفوجرافيك المصوّر',
        extractedText: summaryLines.join('\n').slice(0, 180000),
        sharedWithStudents: false,
        ...(activeAcademicYear ? { academicYear: activeAcademicYear } : {}),
        ...(selectedCurriculumId ? { curriculumId: selectedCurriculumId } : {}),
        ...(activeCurriculumVersionId ? { curriculumVersionId: activeCurriculumVersionId } : {}),
        ...(activeCurriculumSourceIds.length > 0 ? { curriculumSourceIds: activeCurriculumSourceIds } : {}),
        ...(activeDesignTemplateId ? { designTemplateId: activeDesignTemplateId } : {}),
        createdAt: new Date().toISOString(),
      });
      await onRefresh();
      notify('success', 'تم حفظ نسخة الملخص المرتب في المكتبة التعليمية.');
    } catch {
      notify('error', 'تعذر حفظ المحتوى في المكتبة.');
    } finally {
      setSavingToLibrary(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Page Header */}
      <div className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#0A192F] border border-[#D4AF37]/70 flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5 text-[#FDE68A]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-display font-extrabold text-slate-900 dark:text-white">
              استوديو البوسترات والانفوجرافيك المصوّر
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              حوّل أي امتحان مكتوب أو ملف ملخص أو مراجعة نهائية إلى صور بوسترات عربية متقنة بالهوية الرسمية للأستاذ وتنزيل PNG / ZIP / PDF
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Studio vs Archive Switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setStudioTab('studio')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition ${
                studioTab === 'studio'
                  ? 'bg-[#0A192F] text-[#FDE68A] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              استوديو التصميم والإنشاء
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('archive')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition ${
                studioTab === 'archive'
                  ? 'bg-[#C89B3C] text-[#0A192F] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              مذكرات الإنفوجرافيك الكاملة (تحت بعض) ({publishedDecks.length})
            </button>
          </div>
          {studioTab === 'studio' && (
            <>
              <button
                type="button"
                onClick={handleExportCurrentPng}
                disabled={exportingPng || !activePage}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#D4AF37]/60 px-3.5 py-2 text-xs font-bold hover:bg-[#102A43] disabled:opacity-50 whitespace-nowrap"
              >
                {exportingPng ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>تنزيل هذه الصفحة PNG</span>
              </button>
              <button
                type="button"
                onClick={handleExportAllZip}
                disabled={exportingZip || blueprint.pages.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-extrabold hover:bg-[#D4AF37] disabled:opacity-50 whitespace-nowrap"
              >
                {exportingZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileArchive className="w-3.5 h-3.5" />}
                <span>تصدير الكل ZIP ({blueprint.pages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setPdfBookletOpen(true)}
                disabled={blueprint.pages.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#FDE68A] px-3 py-2 text-xs font-extrabold hover:bg-amber-100/70 disabled:opacity-50 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>تصدير كتيب PDF</span>
              </button>
              <button
                type="button"
                onClick={handlePrintAllPages}
                disabled={blueprint.pages.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={handleSaveToLibrary}
                disabled={savingToLibrary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingToLibrary ? 'جاري الحفظ...' : 'حفظ بالمكتبة'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMindMapOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-slate-50 dark:bg-slate-900 text-[#0A192F] dark:text-[#FDE68A] px-3 py-2 text-xs font-extrabold hover:border-[#C89B3C] whitespace-nowrap"
              >
                <GitBranch className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>مقارنة / خريطة ذهنية</span>
              </button>
              <button
                type="button"
                onClick={() => setPublishModalOpen(true)}
                disabled={blueprint.pages.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-extrabold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>نشر للطلاب / الدبلومة</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Dedicated Hierarchical Grade -> Curriculum Infographic Archive */}
      {studioTab === 'archive' && (
        <div className="no-print space-y-5">
          {/* Auto-Convert ALL Old & New Library Items Panel */}
          <div className="rounded-2xl border border-[#C89B3C]/60 bg-gradient-to-l from-[#0A192F] to-[#13294B] text-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-extrabold text-[#FDE68A] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                  <span>التحويل التلقائي لكل المذكرات القديمة والجديدة (بدون اختصار)</span>
                </h2>
                <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                  إجمالي مذكرات المكتبة: <strong className="text-white">{convertibleLibraryItems.length}</strong> · محوّلة ومنشورة: <strong className="text-emerald-300">{convertibleLibraryItems.length - unconvertedLibraryItems.length}</strong> · بانتظار التحويل: <strong className="text-[#FDE68A]">{unconvertedLibraryItems.length}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {unconvertedLibraryItems.length > 0 && (
                  <button
                    type="button"
                    disabled={batchConverting || Boolean(convertingItemId)}
                    onClick={() => void handleBatchConvertAllUnconverted()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-4 py-2 text-xs font-black hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
                  >
                    {batchConverting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>
                      {batchConverting
                        ? `جاري التحويل (${batchProgress?.done ?? 0}/${batchProgress?.total ?? unconvertedLibraryItems.length})...`
                        : `تحويل كل المتبقي دفعة واحدة (${unconvertedLibraryItems.length})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode('auto');
                    setFidelityMode('strict_original');
                    setDensity('balanced');
                    setTargetPagesMode('auto');
                    setStudioTab('studio');
                    notify('info', 'الصق أي نص أو ارفع ملفك ليتم تحويله بالكامل ونشره هنا تحت باقي المذكرات.');
                  }}
                  className="rounded-xl border border-white/25 text-white px-3.5 py-2 text-xs font-bold hover:bg-white/10 whitespace-nowrap"
                >
                  + إضافة نص / ملف جديد
                </button>
              </div>
            </div>

            {batchProgress && (
              <div className="space-y-1.5">
                <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#D4AF37] transition-all duration-300"
                    style={{ width: `${Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100)}%` }}
                  />
                </div>
                {batchProgress.currentTitle && (
                  <p className="text-[11px] text-[#FDE68A] truncate">
                    جاري تحويل المذكرة الكاملة: {batchProgress.currentTitle}
                  </p>
                )}
              </div>
            )}

            {unconvertedLibraryItems.length === 0 ? (
              <div className="rounded-xl bg-white/10 border border-emerald-400/30 px-4 py-2.5 text-xs font-bold text-emerald-200">
                ممتاز! جميع مذكراتك المضافة في المكتبة محوّلة بالكامل إلى إنفوجرافيك وتظهر كلها بالأسفل تحت بعضها.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {unconvertedLibraryItems.slice(0, 12).map((it) => (
                  <div
                    key={it.id}
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{it.title}</p>
                      <p className="text-[10.5px] text-slate-300 truncate">
                        {[it.subject, it.grade].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={batchConverting || Boolean(convertingItemId)}
                      onClick={() => void handleConvertOneLibraryItem(it)}
                      className="rounded-lg bg-[#D4AF37] text-[#0A192F] px-2.5 py-1.5 text-[11px] font-black whitespace-nowrap disabled:opacity-60 shrink-0"
                    >
                      {convertingItemId === it.id ? 'جاري...' : 'تحويل ونشر'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Executive Grade Summary Bar */}
          <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#C89B3C]" />
                  <span>ملخص السنوات الدراسية التي تم إنشاء إنفوجرافيك لها</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  تظهر كل سنة ومناهجها مرتبة تحت بعضها؛ وأي أجزاء من نفس المنهج تتجمع تلقائياً كصفحة واحدة متصلة بدون فراغات.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setArchiveGradeFilter('')}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                  !archiveGradeFilter
                    ? 'bg-[#0A192F] text-[#FDE68A] border-[#0A192F]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                عرض كل السنوات ({curriculumArchiveByGrade.length})
              </button>
            </div>

            {curriculumArchiveByGrade.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                لم يتم نشر أي إنفوجرافيك بعد. صمّم أول إنفوجرافيك واضغط "نشر للطلاب / الدبلومة" ليظهر هنا منظماً حسب السنة والمنهج.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {curriculumArchiveByGrade.map((gItem) => (
                  <button
                    key={gItem.grade}
                    type="button"
                    onClick={() =>
                      setArchiveGradeFilter((cur) => (cur === gItem.grade ? '' : gItem.grade))
                    }
                    className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition tabular-nums whitespace-nowrap ${
                      archiveGradeFilter === gItem.grade
                        ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C] shadow'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-[#C89B3C]'
                    }`}
                  >
                    {gItem.grade} ({gItem.totalDecks} بوستر · {gItem.totalPages} صفحة)
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Vertically Stacked Grades -> Clustered Same-Curriculum Blocks */}
          <div className="space-y-6">
            {curriculumArchiveByGrade
              .filter((g) => !archiveGradeFilter || g.grade === archiveGradeFilter)
              .map((gGroup) => (
                <div
                  key={`grade_blk_${gGroup.grade}`}
                  className="rounded-2xl border-2 border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] overflow-hidden shadow-sm"
                >
                  <div className="bg-[#0A192F] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-display font-black text-[#FDE68A]">
                        {gGroup.grade}
                      </h3>
                      <p className="text-[11px] text-slate-300 tabular-nums">
                        {gGroup.stage ? `${gGroup.stage} · ` : ''}
                        {gGroup.curriculumsList.length} مناهج · {gGroup.totalDecks} إصدار إنفوجرافيك · {gGroup.totalPages} صفحة إجمالاً
                      </p>
                    </div>
                  </div>

                  <div className="p-5 space-y-5">
                    {gGroup.curriculumsList.map((cur) => (
                      <div
                        key={`cur_${gGroup.grade}_${cur.subject}`}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                          <div>
                            <h4 className="text-sm sm:text-base font-display font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                              <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                              <span>منهج: {cur.subject}</span>
                            </h4>
                            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              مجمّع من {cur.decks.length} {cur.decks.length === 1 ? 'ملف/جزء' : 'أجزاء مترابطة تحت نفس المنهج'} بإجمالي {cur.totalPages} صفحة
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setUnifiedCurriculumModal({
                                  grade: gGroup.grade,
                                  subject: cur.subject,
                                  stage: cur.stage || gGroup.stage,
                                  decks: cur.decks,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0A192F] to-[#163C7A] text-[#FDE68A] border border-[#D4AF37] px-3.5 py-2 text-xs font-extrabold whitespace-nowrap shadow"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>عرض المنهج كاملاً كصفحة واحدة متصلة ({cur.totalPages} صفحة)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSubject(cur.subject);
                                setGrade(gGroup.grade);
                                if (gGroup.stage && STAGES.includes(gGroup.stage as StageType)) {
                                  setStage(gGroup.stage as StageType);
                                }
                                setStudioTab('studio');
                                notify('info', `جاهز لإضافة أجزاء جديدة لمنهج ${cur.subject} (${gGroup.grade}).`);
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-3 py-2 text-xs font-bold whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>إضافة جزء للمنهج</span>
                            </button>
                          </div>
                        </div>

                        {/* Stacked Parts / Units under this Curriculum */}
                        <div className="space-y-2.5">
                          {cur.decks.map((deck, idx) => (
                            <div
                              key={deck.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0 flex items-center gap-3">
                                <span className="w-7 h-7 rounded-lg bg-[#0A192F] text-[#FDE68A] font-display font-black text-xs flex items-center justify-center shrink-0 tabular-nums">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                                    {deck.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate tabular-nums">
                                    {[deck.unit, deck.lesson].filter(Boolean).join(' · ') || 'جزء من المنهج'} · {deck.pageCount || deck.blueprint?.pages?.length || 1} صفحات
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBlueprint(deck.blueprint);
                                    setTitleInput(deck.title);
                                    setSubject(deck.subject);
                                    setGrade(deck.grade);
                                    setThemeId(deck.blueprint.themeId || 'royal_navy_gold');
                                    setEditingPublishedId(deck.id);
                                    setIsSamplePreview(false);
                                    setActivePageIndex(0);
                                    setStudioTab('studio');
                                    notify('info', `تم فتح "${deck.title}" على لوحة التصميم.`);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>تعديل في اللوحة</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deletePublishedPosterDeck(deck.id, deck.title);
                                    setPublishedDecks((prev) => prev.filter((x) => x.id !== deck.id));
                                    notify('success', `تم حذف البوستر "${deck.title}".`);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 px-2.5 py-1.5 text-[11px] font-semibold"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>حذف</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Main Two-Zone Workspace */}
      {studioTab === 'studio' && (
      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Right Column (4 cols): Source Input, Template Mode & Branding Controls */}
        <div className="xl:col-span-4 space-y-4">
          {/* 1-Click Full Booklet Complete Infographic Preset */}
          <div className="rounded-2xl border border-[#C89B3C]/60 bg-gradient-to-l from-[#0A192F] to-[#13294B] text-white p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-extrabold text-[#FDE68A] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                  <span>تحويل المذكرة كاملة تلقائياً (بدون اختصار)</span>
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                  أي ملف مرفوع أو نص ملصوق يتحول بالكامل من أوله لآخره إلى صفحات إنفوجرافيك متتالية تحت بعضها في مكان واحد مخصص.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode('auto');
                  setFidelityMode('strict_original');
                  setDensity('balanced');
                  setTargetPagesMode('auto');
                  setViewLayout('all_pages');
                  notify('success', 'تم تفعيل وضع المذكرة الكاملة بدون اختصار (صفحات تلقائية تحت بعضها)! الصق نصك أو ارفع ملفك ثم اضغط توليد.');
                }}
                className="rounded-xl bg-[#D4AF37] text-[#0A192F] px-3 py-1.5 text-[11px] font-black whitespace-nowrap hover:brightness-105"
              >
                تفعيل وضع المذكرة الكاملة 100%
              </button>
              <button
                type="button"
                onClick={() => setStudioTab('archive')}
                className="rounded-xl border border-white/25 text-white px-3 py-1.5 text-[11px] font-bold whitespace-nowrap hover:bg-white/10"
              >
                عرض الكل تحت بعض ({publishedDecks.length})
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-4">
            {/* Design Catalog Quick Template Picker */}
            {designCatalog.length > 0 && (
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                  قالب كتالوج التصميم الذكي (اختياري)
                </label>
                <select
                  value={activeDesignTemplateId}
                  onChange={(e) => {
                    const tpl = designCatalog.find((t) => t.id === e.target.value);
                    setActiveDesignTemplateId(e.target.value);
                    if (tpl) {
                      if (tpl.posterMode) setMode(tpl.posterMode);
                      if (tpl.themeId) handleThemeLiveChange(tpl.themeId);
                      notify('info', `تم تطبيق قالب "${tpl.name}" من الكتالوج.`);
                    }
                  }}
                  className="w-full rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="">-- اختيار تلقائي / القالب الحالي --</option>
                  {designCatalog
                    .filter((t) => t.enabled)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} (v{t.versionNumber})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Step 1: Design Mode */}
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-2">
                نوع البوستر المطلوب
              </label>
              <div className="grid grid-cols-2 gap-2">
                {MODE_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`rounded-xl border p-2.5 text-right transition-colors ${
                      mode === m.id
                        ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <p className={`text-xs font-bold ${mode === m.id ? 'text-[#FDE68A]' : 'text-slate-800 dark:text-slate-100'}`}>
                      {m.label}
                    </p>
                    <p className={`text-[10.5px] mt-0.5 leading-snug ${mode === m.id ? 'text-slate-300' : 'text-slate-500'}`}>
                      {m.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Page Packing, Fidelity & Pre-Generation Controls */}
            {mode !== 'cover' && (
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 p-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    مستوى الالتزام بالنص الأصلي
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFidelityMode('strict_original')}
                      className={`rounded-xl border px-2 py-1.5 text-center transition-colors ${
                        fidelityMode === 'strict_original'
                          ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="block font-extrabold">الالتزام الكامل بالنص</span>
                      <span className="block text-[9.5px] opacity-80">حفظ المصطلحات والأرقام حرفياً</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFidelityMode('light_rephrase')}
                      className={`rounded-xl border px-2 py-1.5 text-center transition-colors ${
                        fidelityMode === 'light_rephrase'
                          ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="block font-extrabold">إعادة صياغة مبسطة</span>
                      <span className="block text-[9.5px] opacity-80">تنسيق واضح دون حذف حقائق</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    توزيع الكلمات والكثافة في كل صفحة
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    {[
                      { id: 'balanced' as const, label: 'ذكي شامل', hint: 'يملأ الصفحة ويقلب تلقائياً' },
                      { id: 'dense' as const, label: 'مكثّف جداً', hint: 'أكبر قدر كلمات بالصفحة' },
                      { id: 'detailed' as const, label: 'مفصّل مريح', hint: 'صفحات أكثر وخط أوسع' },
                    ].map((dOpt) => (
                      <button
                        key={dOpt.id}
                        type="button"
                        onClick={() => setDensity(dOpt.id)}
                        className={`rounded-xl border px-2 py-1.5 text-center transition-colors ${
                          density === dOpt.id
                            ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="block font-extrabold">{dOpt.label}</span>
                        <span className={`block text-[9.5px] ${density === dOpt.id ? 'text-slate-300' : 'text-slate-400'}`}>
                          {dOpt.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      تحديد عدد الصفحات
                    </label>
                    <select
                      value={targetPagesMode}
                      onChange={(e) => setTargetPagesMode(e.target.value as 'auto' | 'custom')}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold"
                    >
                      <option value="auto">تلقائي حسب المحتوى (موصى به)</option>
                      <option value="custom">تحديد عدد صفحات مبدئي</option>
                    </select>
                  </div>
                  {targetPagesMode === 'custom' ? (
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                        العدد المستهدف
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={80}
                        value={customTargetPages}
                        onChange={(e) => setCustomTargetPages(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold tabular-nums"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                        حجم الصفحة
                      </label>
                      <select
                        value={pageSize}
                        onChange={(e) => {
                          const ps = e.target.value as PosterPageSize;
                          setPageSize(ps);
                          setBlueprint((prev) => ({ ...prev, pageSize: ps }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold"
                      >
                        <option value="a4_portrait">A4 عمودي قياسي</option>
                        <option value="compact_a4">A4 مضغوط عالي السعة</option>
                        <option value="wide_slide">شريحة عريضة أفقية</option>
                      </select>
                    </div>
                  )}
                </div>

                {targetPagesMode === 'custom' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      حجم الصفحة
                    </label>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        const ps = e.target.value as PosterPageSize;
                        setPageSize(ps);
                        setBlueprint((prev) => ({ ...prev, pageSize: ps }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-[11px] font-bold"
                    >
                      <option value="a4_portrait">A4 عمودي قياسي</option>
                      <option value="compact_a4">A4 مضغوط عالي السعة</option>
                      <option value="wide_slide">شريحة عريضة أفقية</option>
                    </select>
                  </div>
                )}

                <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeIllustrations}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setIncludeIllustrations(val);
                      setBlueprint((prev) => ({ ...prev, includeIllustrations: val }));
                    }}
                    className="rounded accent-[#0A192F]"
                  />
                  <span>تضمين الرسوم التوضيحية والأيقونات التعليمية داخل البطاقات</span>
                </label>
              </div>
            )}

            {/* Step 2: Content Source Tabs */}
            <div>
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 mb-3">
                <button
                  type="button"
                  onClick={() => setInputTab('text')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold ${
                    inputTab === 'text'
                      ? 'bg-white dark:bg-[#0D1B30] text-[#0A192F] dark:text-[#FDE68A] shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>نص مكتوب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('file')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold ${
                    inputTab === 'file'
                      ? 'bg-white dark:bg-[#0D1B30] text-[#0A192F] dark:text-[#FDE68A] shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>ملف PDF/Word</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('platform')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold ${
                    inputTab === 'platform'
                      ? 'bg-white dark:bg-[#0D1B30] text-[#0A192F] dark:text-[#FDE68A] shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>من المنصة</span>
                </button>
              </div>

              {inputTab === 'file' && (
                <div className="mb-3">
                  <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] bg-slate-50/70 dark:bg-slate-900/40 p-4 cursor-pointer text-center">
                    <Upload className="w-6 h-6 text-[#C89B3C]" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {uploadedFile ? uploadedFile.name : 'اختر ملف ملخص أو امتحان (PDF, DOCX, PPTX, TXT, صورة)'}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setUploadedFile(f);
                        if (f && !titleInput) {
                          setTitleInput(f.name.replace(/\.[^.]+$/, ''));
                        }
                      }}
                    />
                  </label>
                </div>
              )}

              {inputTab === 'platform' && (
                <div className="space-y-2.5 mb-3">
                  {approvedCurriculumPool.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50/30 dark:bg-slate-900/50 p-2.5">
                      <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        استيراد درس واحد أو دمج عدة دروس من مركز المناهج ({approvedCurriculumPool.length})
                      </label>
                      <select
                        value={selectedCurriculumId}
                        onChange={(e) => handleLoadCurriculumEntry(e.target.value)}
                        className="w-full rounded-xl border border-emerald-400/70 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                      >
                        <option value="">-- اختر درساً واحداً معتمداً --</option>
                        {approvedCurriculumPool.map((ce) => (
                          <option key={ce.id} value={ce.id}>
                            [{ce.academicYear} · {ce.educationSystem}] {ce.grade} — {ce.lesson} (v{ce.activeVersionNumber})
                          </option>
                        ))}
                      </select>

                      {approvedCurriculumPool.length > 1 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                            {approvedCurriculumPool.map((ce) => {
                              const checked = selectedCurriculumIds.includes(ce.id);
                              return (
                                <label
                                  key={`chk_${ce.id}`}
                                  className="flex items-center gap-2 text-[11px] cursor-pointer text-slate-700 dark:text-slate-300"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      setSelectedCurriculumIds((prev) =>
                                        e.target.checked
                                          ? [...prev, ce.id]
                                          : prev.filter((id) => id !== ce.id)
                                      )
                                    }
                                    className="rounded accent-emerald-600"
                                  />
                                  <span className="truncate">
                                    {ce.grade} · {ce.unit} — {ce.lesson}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleMergeSelectedCurriculums(
                                  approvedCurriculumPool.filter((e) =>
                                    selectedCurriculumIds.includes(e.id)
                                  )
                                )
                              }
                              className="flex-1 rounded-lg bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold hover:bg-emerald-800 whitespace-nowrap"
                            >
                              دمج الدروس المحددة ({selectedCurriculumIds.length})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleMergeSelectedCurriculums(
                                  approvedCurriculumPool.filter(
                                    (e) => e.grade === grade && e.subject === subject
                                  ).length > 0
                                    ? approvedCurriculumPool.filter(
                                        (e) => e.grade === grade && e.subject === subject
                                      )
                                    : approvedCurriculumPool
                                )
                              }
                              className="rounded-lg border border-emerald-600 text-emerald-800 dark:text-emerald-300 px-2.5 py-1.5 text-[11px] font-bold hover:bg-emerald-100/60 whitespace-nowrap"
                            >
                              دمج كل دروس الصف والمادة
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {libraryItems.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        استيراد مصدر من المكتبة التعليمية
                      </label>
                      <select
                        value={selectedLibraryId}
                        onChange={(e) => handleLoadLibraryItem(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        <option value="">-- اختر ملخصاً أو درساً من المكتبة ({libraryItems.length}) --</option>
                        {libraryItems.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title} ({item.subject} - {item.grade})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {exams.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        أو استيراد امتحان لتحويله لبوسترات مصوّرة
                      </label>
                      <select
                        value={selectedExamId}
                        onChange={(e) => handleLoadExam(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        <option value="">-- اختر امتحاناً محفوظاً ({exams.length}) --</option>
                        {exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title} ({ex.questions.length} سؤالاً - {ex.grade})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {diplomaSources.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        استيراد من مكتبة الدبلومة التربوية
                      </label>
                      <select
                        value={selectedDiplomaSourceId}
                        onChange={(e) => handleLoadDiplomaSource(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        <option value="">-- اختر مرجعاً من التربوي ({diplomaSources.length}) --</option>
                        {diplomaSources.map((ds) => (
                          <option key={ds.id} value={ds.id}>
                            {ds.title} ({ds.courseName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {diplomaExams.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        استيراد امتحان من الدبلومة التربوية
                      </label>
                      <select
                        value={selectedDiplomaExamId}
                        onChange={(e) => handleLoadDiplomaExam(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        <option value="">-- اختر امتحاناً بالتربوي ({diplomaExams.length}) --</option>
                        {diplomaExams.map((dx) => (
                          <option key={dx.id} value={dx.id}>
                            {dx.title} ({dx.questions.length} سؤالاً - {dx.courseName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    النص المكتوب (الامتحان أو الملخص أو المراجعة)
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {rawText.trim() ? `${rawText.trim().length} حرف` : 'جاهز للصق'}
                  </span>
                </div>
                <textarea
                  rows={7}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="الصق هنا نص الامتحان (بابل شيت أو مقالي) أو ملخص الدرس أو المراجعة النهائية، وسيقوم الاستوديو بتحويله لبوسترات مصوّرة جاهزة..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-relaxed"
                />
              </div>
            </div>

            {/* Step 3: Academic & Brand Metadata */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">العنوان الرئيسي على البوستر (اختياري)</label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="مثال: المراجعة النهائية - الوحدة الأولى (قارتي آسيا وأوروبا)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">المادة</label>
                  <select
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      setTeacherSubtitle(`معلم ${e.target.value}`);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">الترم / السنة</label>
                  <input
                    type="text"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">المرحلة</label>
                  <select
                    value={stage}
                    onChange={(e) => {
                      const st = e.target.value as StageType;
                      setStage(st);
                      setGrade((GRADES_BY_STAGE[st] || ALL_GRADES)[0]);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">الصف الدراسي</label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  >
                    {(GRADES_BY_STAGE[stage] || ALL_GRADES).map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">لوحة الألوان الرسمية</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {POSTER_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleThemeLiveChange(t.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold text-right ${
                        themeId === t.id
                          ? 'border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/30'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-[#D4AF37] shrink-0"
                        style={{ background: `linear-gradient(135deg, ${t.primaryNavy} 55%, ${t.gold} 100%)` }}
                      />
                      <span className="truncate">{t.label.split('(')[0].trim()}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">اسم المدرس على الغلاف</label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    onBlur={syncBrandToBlueprint}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">الوصف أسفل الاسم</label>
                  <input
                    type="text"
                    value={teacherSubtitle}
                    onChange={(e) => setTeacherSubtitle(e.target.value)}
                    onBlur={syncBrandToBlueprint}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">واتساب</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phonePrimary}
                    onChange={(e) => setPhonePrimary(e.target.value)}
                    onBlur={syncBrandToBlueprint}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">هاتف إضافي</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phoneSecondary}
                    onChange={(e) => setPhoneSecondary(e.target.value)}
                    onBlur={syncBrandToBlueprint}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={includeAnswerKey}
                  onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                  className="rounded accent-[#0A192F]"
                />
                <span>إضافة صفحة نموذج الإجابة التلقائي للامتحانات</span>
              </label>

              <button
                type="button"
                onClick={handleComposePosters}
                disabled={generating}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#0A192F] to-[#163C7A] text-[#FDE68A] border-2 border-[#D4AF37] py-3 px-4 text-sm font-display font-extrabold shadow-lg hover:brightness-110 disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري تصميم البوسترات بالذكاء الاصطناعي...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>تحويل وتصميم البوسترات الآن</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Left Stage (8 cols): Live Canvas + Page Controls + Inline Live Editor */}
        <div className="xl:col-span-8 space-y-4">
          {/* Canvas Control Bar + Per-Page Management */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  disabled={activePageIndex === 0}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  title="الصفحة السابقة"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-[340px] sm:max-w-[440px]">
                  {blueprint.pages.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActivePageIndex(idx);
                        setViewLayout('single');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap tabular-nums ${
                        viewLayout === 'single' && idx === activePageIndex
                          ? 'bg-[#0A192F] text-[#FDE68A] border border-[#D4AF37]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      صفحة {p.pageNumber}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActivePageIndex((i) => Math.min(blueprint.pages.length - 1, i + 1))}
                  disabled={activePageIndex >= blueprint.pages.length - 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  title="الصفحة التالية"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums px-1">
                  ({activePageIndex + 1} / {blueprint.pages.length})
                </span>
                {blueprint.pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setViewLayout((v) => (v === 'single' ? 'all_pages' : 'single'))}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                      viewLayout === 'all_pages'
                        ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{viewLayout === 'all_pages' ? 'عرض صفحة بصفحة' : 'عرض كل الصفحات متتابعة'}</span>
                  </button>
                )}
                {isSamplePreview && (
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/50 rounded-lg px-2 py-0.5">
                    معاينة نموذجية جاهزة للتجربة
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activePage?.layoutType === 'exam_sheet' && (
                  <button
                    type="button"
                    onClick={() => setShowAnswersInline((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                      showAnswersInline
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {showAnswersInline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{showAnswersInline ? 'إخفاء الحلول بالورقة' : 'إظهار الحلول بالورقة'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setEditorOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                    editorOpen
                      ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تعديل نصوص الصفحة</span>
                </button>

                <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => Math.max(0.45, Number((z - 0.08).toFixed(2))))}
                    className="p-0.5 hover:text-[#C89B3C]"
                    title="تصغير المعاينة"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-bold tabular-nums px-1">{Math.round(zoomScale * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => Math.min(1, Number((z + 0.08).toFixed(2))))}
                    className="p-0.5 hover:text-[#C89B3C]"
                    title="تكبير المعاينة"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {activePage && (
              <PageAudioNoteRecorder
                audioDataUrl={activePage.teacherAudioDataUrl}
                onSaveAudio={(dataUrl) =>
                  updateActivePage((page) => ({
                    ...page,
                    teacherAudioDataUrl: dataUrl,
                  }))
                }
                notify={notify}
              />
            )}

            {/* Single-Page Management Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-500">إدارة الصفحة ({activePageIndex + 1}):</span>
                <button
                  type="button"
                  disabled={activePageIndex === 0}
                  onClick={() => handleMoveActivePage(-1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ArrowRight className="w-3 h-3" />
                  <span>تقديم</span>
                </button>
                <button
                  type="button"
                  disabled={activePageIndex >= blueprint.pages.length - 1}
                  onClick={() => handleMoveActivePage(1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>تأخير</span>
                </button>
                <button
                  type="button"
                  disabled={regeneratingPageIndex !== null}
                  onClick={() => void handleRegenerateActivePage()}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 px-2.5 py-1 font-bold disabled:opacity-50"
                >
                  {regeneratingPageIndex === activePageIndex ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>إعادة توليد هذه الصفحة</span>
                </button>
                <button
                  type="button"
                  disabled={regeneratingPageIndex !== null}
                  onClick={() => {
                    setRepairInstruction('');
                    setRepairModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 px-2.5 py-1 font-bold"
                >
                  <Wrench className="w-3 h-3" />
                  <span>إصلاح خطأ بالصفحة</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddBlankPage}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1 font-bold"
                >
                  <Plus className="w-3 h-3" />
                  <span>إضافة صفحة جديدة</span>
                </button>
                <button
                  type="button"
                  disabled={blueprint.pages.length <= 1}
                  onClick={() => setDeletePageConfirmIndex(activePageIndex)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 px-2.5 py-1 font-bold disabled:opacity-40"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>حذف الصفحة</span>
                </button>
              </div>
            </div>
          </div>

          {activePage && (
            <GoogleAiAuditPanel
              mode="poster_deck"
              title={`${blueprint.title || activePage.heroTitle} (صفحة ${activePage.pageNumber})`}
              subject={blueprint.subject || subject}
              grade={blueprint.grade || grade}
              text={[
                activePage.heroTitle,
                activePage.lessonSubtitle || '',
                ...(activePage.sections || []).map((s) => {
                  const bLines = (s.bullets || []).map((b) => `- ${b.label ? `${b.label}: ` : ''}${b.text}`);
                  const cLines = (s.comparisonColumns || []).map(
                    (c) => `[${c.title}]: ${(c.bullets || []).join(' / ')}`
                  );
                  return `${s.title}\n${[...bLines, ...cLines].join('\n')}`;
                }),
                ...(activePage.highlights || []).map((h) => `* ${h}`),
              ]
                .filter(Boolean)
                .join('\n\n')}
              compactLabel={`مراجعة وتعديل صفحة البوستر (${activePage.pageNumber}) ببحث جوجل الحي`}
              notify={notify}
              onApplyIssueFix={(issue) => {
                const cleanFix = (issue.patchedText || issue.suggestedFix || '').trim();
                if (!cleanFix) return;
                const lines = cleanFix
                  .split('\n')
                  .map((l) => l.replace(/^[-*•]\s*/, '').trim())
                  .filter(Boolean);
                updateActivePage((page) => {
                  if (page.sections.length === 0) {
                    return {
                      ...page,
                      sections: [
                        {
                          id: makeId('sec'),
                          title: 'تعديل ومراجعة علمية معتمدة',
                          colorTheme: 'navy',
                          illustrationKey: 'books',
                          layoutVariant: 'scene_bullets',
                          bullets: lines.slice(0, 8).map((line) => ({ label: 'نقطة', text: line })),
                        },
                      ],
                    };
                  }
                  const hasTarget = page.sections.some(
                    (s) => s.title.includes(issue.targetLabel) || s.id === issue.targetId
                  );
                  const updatedSections = page.sections.map((s, sIdx) => {
                    const match = hasTarget
                      ? s.title.includes(issue.targetLabel) || s.id === issue.targetId
                      : sIdx === 0;
                    if (!match) return s;
                    return {
                      ...s,
                      bullets: lines.slice(0, 8).map((line, i) => ({
                        label: s.bullets?.[i]?.label || 'معلومة مصححة',
                        text: line,
                      })),
                    };
                  });
                  return { ...page, sections: updatedSections };
                });
              }}
              onRestoreOriginal={(_origItems, origText) => {
                if (!origText) return;
                const lines = origText
                  .split('\n')
                  .map((l) => l.trim())
                  .filter((l) => l.startsWith('- '))
                  .map((l) => l.replace(/^-\s*/, ''));
                if (lines.length > 0) {
                  updateActivePage((page) => ({
                    ...page,
                    sections: page.sections.map((s, idx) =>
                      idx === 0
                        ? { ...s, bullets: lines.slice(0, 6).map((t) => ({ label: 'نقطة', text: t })) }
                        : s
                    ),
                  }));
                }
              }}
            />
          )}

          {/* Real Phase-3 Completeness Audit Report Panel */}
          {blueprint.auditReport && (
            <div
              className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                blueprint.auditReport.allItemsDistributed &&
                !blueprint.auditReport.targetPageShortfallWarning &&
                !blueprint.auditReport.unreadableSegmentsWarning
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20'
                  : 'border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/25'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display font-bold text-slate-900 dark:text-white">
                  {blueprint.auditReport.allItemsDistributed ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  )}
                  <span>مؤشر التحقق الفعلي من اكتمال المحتوى</span>
                  <span className="rounded-full bg-[#0A192F] text-[#FDE68A] px-2.5 py-0.5 text-[11px] tabular-nums">
                    التغطية المحققة: {blueprint.auditReport.distributionRatioPct}%
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    الحقائق الموزعة: {blueprint.auditReport.distributedFactsCount} / {blueprint.auditReport.totalImportantFactsCount}
                  </span>
                  <span>·</span>
                  <span>
                    الأرقام والتواريخ: {blueprint.auditReport.preservedSourceAnchorsCount} / {blueprint.auditReport.totalSourceAnchorsCount}
                  </span>
                  <span>·</span>
                  <span>الصفحات: {blueprint.auditReport.generatedPageCount}</span>
                </div>
              </div>

              {blueprint.auditReport.catalogTemplateName && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  القالب المعتمد المستخدم: <strong>{blueprint.auditReport.catalogTemplateName}</strong> · وضع الصياغة:{' '}
                  <strong>
                    {blueprint.auditReport.fidelityMode === 'strict_original'
                      ? 'الالتزام الكامل بالنص الأصلي'
                      : 'إعادة صياغة مبسطة دون حذف'}
                  </strong>
                </p>
              )}

              {blueprint.auditReport.targetPageShortfallWarning && (
                <div className="rounded-xl border border-amber-300 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                  تنبيه عدد الصفحات: {blueprint.auditReport.targetPageShortfallWarning}
                </div>
              )}

              {blueprint.auditReport.unreadableSegmentsWarning && (
                <div className="rounded-xl border border-rose-300 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-[11px] font-bold text-rose-800 dark:text-rose-200">
                  تنبيه قراءة المصدر: {blueprint.auditReport.unreadableSegmentsWarning}
                </div>
              )}

              {blueprint.auditReport.missingItems.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-white/90 dark:bg-slate-900/80 p-2.5 space-y-1">
                  <p className="text-[11px] font-extrabold text-amber-900 dark:text-amber-200">
                    عناصر تحتاج مراجعة يدوية ({blueprint.auditReport.missingItems.length}):
                  </p>
                  <ul className="list-disc pr-4 text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5 max-h-24 overflow-y-auto">
                    {blueprint.auditReport.missingItems.map((mItem, mIdx) => (
                      <li key={mIdx}>{mItem}</li>
                    ))}
                  </ul>
                </div>
              )}

              {blueprint.auditReport.duplicateSectionsWarning.length > 0 && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                  ملاحظة تكرار: {blueprint.auditReport.duplicateSectionsWarning.join(' · ')}
                </p>
              )}
            </div>
          )}

          {/* Post-Summary Interactive & Editions Bar */}
          <div className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 px-1">
                إصدار الملخص:
              </span>
              {[
                { id: 'full' as PosterEdition, label: 'نسخة الشرح الكاملة' },
                { id: 'student_practice' as PosterEdition, label: 'نسخة الطالب (مفرّغة)' },
                { id: 'pocket_revision' as PosterEdition, label: 'ملخص ليلة الامتحان' },
              ].map((ed) => (
                <button
                  key={ed.id}
                  type="button"
                  onClick={() => setEdition(ed.id)}
                  className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                    edition === ed.id
                      ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A] shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                  }`}
                >
                  {ed.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowQrCode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                  showQrCode
                    ? 'border-emerald-500/60 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
                title="تضمين كود QR على البوسترات للوصول السريع للمنصة"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{showQrCode ? 'QR: مفعّل' : 'QR: مخفي'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFlashcardsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-200 px-3 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>بطاقات الحفظ</span>
              </button>
              <button
                type="button"
                onClick={() => setQuizOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 px-3 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>تحدي 5 دقائق</span>
              </button>
              <button
                type="button"
                disabled={audioLoading}
                onClick={() => void toggleAudioNarration()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  isSpeaking || studioAudioUrl
                    ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                }`}
              >
                {audioLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isSpeaking ? (
                  <Square className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {audioLoading
                    ? 'جاري التوليد...'
                    : isSpeaking || studioAudioUrl
                    ? 'إيقاف الصوت'
                    : 'استماع صوتي AI'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSocialPackOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>باقة النشر والتواصل</span>
              </button>
            </div>
          </div>

          {studioAudioUrl && (
            <div className="rounded-xl border border-[#C89B3C]/60 bg-amber-50/70 dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-[#FDE68A]">
                الشرح الصوتي الاحترافي بالذكاء الاصطناعي (WAV)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <audio controls autoPlay src={studioAudioUrl} className="h-8 max-w-full" />
                <a
                  href={studioAudioUrl}
                  download={`${(blueprint.title || 'recap').replace(/[^\w\u0600-\u06FF-]+/g, '_')}.wav`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold"
                >
                  <Download className="w-3 h-3" />
                  <span>تنزيل</span>
                </a>
                <button
                  type="button"
                  onClick={() => setStudioAudioUrl(null)}
                  className="p-1 text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Live Inline Text & Layout Editor Drawer */}
          {editorOpen && activePage && (
            <div className="rounded-2xl border border-[#C89B3C]/60 bg-amber-50/50 dark:bg-[#0D1B30] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-display font-extrabold text-slate-900 dark:text-[#FDE68A] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#C89B3C]" />
                  <span>تعديل محتوى الصفحة ({activePage.pageNumber}) مباشرة قبل التصدير</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setBlueprint(createSampleBlueprint(settings));
                    setIsSamplePreview(true);
                    setActivePageIndex(0);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>استعادة النموذج الافتراضي</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold mb-1">قالب هذه الصفحة</label>
                  <select
                    value={activePage.layoutType}
                    onChange={(e) =>
                      updateActivePage((p) => ({
                        ...p,
                        layoutType: e.target.value as PosterLayoutType,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="cover">غلاف مذكرة فخم</option>
                    <option value="infographic_split">انفوجرافيك مقسّم (مقارنات وتضاريس)</option>
                    <option value="lesson_cards">بطاقات درس مصوّرة</option>
                    <option value="exam_sheet">ورقة امتحان مصوّرة</option>
                    <option value="answer_key">صفحة نموذج الإجابة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">الشريط الرئيسي العلوي</label>
                  <input
                    type="text"
                    value={activePage.ribbonTitle}
                    onChange={(e) => updateActivePage((p) => ({ ...p, ribbonTitle: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">العنوان الكبير</label>
                  <input
                    type="text"
                    value={activePage.heroTitle}
                    onChange={(e) => updateActivePage((p) => ({ ...p, heroTitle: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold mb-1">شارة الدرس / النموذج</label>
                  <input
                    type="text"
                    value={activePage.lessonBadge || ''}
                    onChange={(e) => updateActivePage((p) => ({ ...p, lessonBadge: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">العنوان الفرعي للدرس</label>
                  <input
                    type="text"
                    value={activePage.lessonSubtitle || ''}
                    onChange={(e) => updateActivePage((p) => ({ ...p, lessonSubtitle: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">نص الختم الأصفر / الأمنية</label>
                  <input
                    type="text"
                    value={activePage.stampText || ''}
                    onChange={(e) => updateActivePage((p) => ({ ...p, stampText: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Quick Section Illustration, Bullets, Table & Flow Direct Editor */}
              {activePage.sections.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      أقسام الصفحة ونقاط الشرح والجداول والرسوم التوضيحية:
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateActivePage((p) => ({
                          ...p,
                          sections: [
                            ...p.sections,
                            {
                              id: makeId('sec'),
                              title: `قسم إضافي ${p.sections.length + 1}`,
                              colorTheme: p.sections.length % 2 === 0 ? 'navy' : 'crimson',
                              illustrationKey: 'books',
                              layoutVariant: 'scene_bullets',
                              bullets: [{ label: 'معلومة', text: 'اكتب الشرح هنا' }],
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2 py-1 text-[10px] font-bold whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إضافة قسم</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {activePage.sections.map((sec, sIdx) => (
                      <div
                        key={sec.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={sec.title}
                            onChange={(e) =>
                              updateActivePage((p) => ({
                                ...p,
                                sections: p.sections.map((item, idx) =>
                                  idx === sIdx ? { ...item, title: e.target.value } : item
                                ),
                              }))
                            }
                            placeholder="عنوان القسم"
                            className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-bold"
                          />
                          <select
                            value={sec.illustrationKey || 'books'}
                            onChange={(e) =>
                              updateActivePage((p) => ({
                                ...p,
                                sections: p.sections.map((item, idx) =>
                                  idx === sIdx
                                    ? { ...item, illustrationKey: e.target.value as PosterIllustrationKey }
                                    : item
                                ),
                              }))
                            }
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px]"
                          >
                            {Object.entries(POSTER_ILLUSTRATION_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>{lbl}</option>
                            ))}
                          </select>
                          {activePage.sections.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActivePage((p) => ({
                                  ...p,
                                  sections: p.sections.filter((_, idx) => idx !== sIdx),
                                }))
                              }
                              className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                              title="حذف القسم"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={sec.subBanner || ''}
                          onChange={(e) =>
                            updateActivePage((p) => ({
                              ...p,
                              sections: p.sections.map((item, idx) =>
                                idx === sIdx ? { ...item, subBanner: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="عنوان فرعي مختصر (اختياري)"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px]"
                        />

                        {sec.bullets && sec.bullets.length > 0 && (
                          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                            {sec.bullets.map((b, bIdx) => (
                              <div key={bIdx} className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={b.label || ''}
                                  onChange={(e) =>
                                    updateActivePage((p) => ({
                                      ...p,
                                      sections: p.sections.map((item, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...item,
                                              bullets: (item.bullets || []).map((bl, bi) =>
                                                bi === bIdx ? { ...bl, label: e.target.value } : bl
                                              ),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  placeholder="تصنيف"
                                  className="w-24 rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10.5px] font-bold"
                                />
                                <input
                                  type="text"
                                  value={b.text}
                                  onChange={(e) =>
                                    updateActivePage((p) => ({
                                      ...p,
                                      sections: p.sections.map((item, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...item,
                                              bullets: (item.bullets || []).map((bl, bi) =>
                                                bi === bIdx ? { ...bl, text: e.target.value } : bl
                                              ),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  placeholder="نص المعلومة"
                                  className="flex-1 min-w-0 rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10.5px]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActivePage((p) => ({
                                      ...p,
                                      sections: p.sections.map((item, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...item,
                                              bullets: (item.bullets || []).filter((_, bi) => bi !== bIdx),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="p-0.5 text-rose-500"
                                  title="حذف النقطة"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {sec.tableData && sec.tableData.rows?.length > 0 && (
                          <div className="space-y-1 max-h-32 overflow-y-auto border-t border-slate-100 dark:border-slate-800 pt-1">
                            <p className="text-[10px] font-bold text-slate-500">صفوف جدول المقارنة:</p>
                            {sec.tableData.rows.map((row, rIdx) => (
                              <div key={rIdx} className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                                {row.map((cell, cIdx) => (
                                  <input
                                    key={cIdx}
                                    type="text"
                                    value={cell}
                                    onChange={(e) =>
                                      updateActivePage((p) => ({
                                        ...p,
                                        sections: p.sections.map((item, idx) => {
                                          if (idx !== sIdx || !item.tableData) return item;
                                          const nextRows = item.tableData.rows.map((rr, ri) =>
                                            ri === rIdx
                                              ? rr.map((cc, ci) => (ci === cIdx ? e.target.value : cc))
                                              : rr
                                          );
                                          return {
                                            ...item,
                                            tableData: { ...item.tableData, rows: nextRows },
                                          };
                                        }),
                                      }))
                                    }
                                    className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10.5px]"
                                  />
                                ))}
                              </div>
                            ))}
                          </div>
                        )}

                        {sec.flowSteps && sec.flowSteps.length > 0 && (
                          <div className="space-y-1 border-t border-slate-100 dark:border-slate-800 pt-1">
                            <p className="text-[10px] font-bold text-slate-500">خطوات التسلسل:</p>
                            {sec.flowSteps.map((st, fIdx) => (
                              <div key={fIdx} className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={st.title}
                                  onChange={(e) =>
                                    updateActivePage((p) => ({
                                      ...p,
                                      sections: p.sections.map((item, idx) =>
                                        idx === sIdx && item.flowSteps
                                          ? {
                                              ...item,
                                              flowSteps: item.flowSteps.map((fs, fi) =>
                                                fi === fIdx ? { ...fs, title: e.target.value } : fs
                                              ),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="w-28 rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10.5px] font-bold"
                                />
                                <input
                                  type="text"
                                  value={st.detail}
                                  onChange={(e) =>
                                    updateActivePage((p) => ({
                                      ...p,
                                      sections: p.sections.map((item, idx) =>
                                        idx === sIdx && item.flowSteps
                                          ? {
                                              ...item,
                                              flowSteps: item.flowSteps.map((fs, fi) =>
                                                fi === fIdx ? { ...fs, detail: e.target.value } : fs
                                              ),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="flex-1 min-w-0 rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10.5px]"
                                />
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            updateActivePage((p) => ({
                              ...p,
                              sections: p.sections.map((item, idx) =>
                                idx === sIdx
                                  ? {
                                      ...item,
                                      bullets: [...(item.bullets || []), { label: 'نقطة', text: 'تفصيل إضافي' }],
                                    }
                                  : item
                              ),
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0A192F] dark:text-[#FDE68A]"
                        >
                          <Plus className="w-3 h-3" />
                          <span>إضافة سطر شرح</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* QR Destination + Editable Highlights + Editable Exam Tricks */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-amber-200/70 dark:border-slate-800">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      أهم النقاط للحفظ (تعديل مباشر):
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateActivePage((p) => ({
                          ...p,
                          highlights: [...(p.highlights || []), 'نقطة مهمة جديدة للحفظ والمراجعة'],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2 py-1 text-[10px] font-bold whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إضافة نقطة</span>
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {(activePage.highlights || []).map((hl, hIdx) => (
                      <div key={hIdx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={hl}
                          onChange={(e) =>
                            updateActivePage((p) => ({
                              ...p,
                              highlights: (p.highlights || []).map((item, idx) =>
                                idx === hIdx ? e.target.value : item
                              ),
                            }))
                          }
                          className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateActivePage((p) => ({
                              ...p,
                              highlights: (p.highlights || []).filter((_, idx) => idx !== hIdx),
                            }))
                          }
                          className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                          title="حذف النقطة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="pt-1">
                    <label className="block text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                      رابط كود الـ QR المطبوع على البوستر:
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={qrTargetUrl}
                      onChange={(e) => setQrTargetUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      تريكات وأسئلة الامتحان المتوقعة (س/ج):
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateActivePage((p) => ({
                          ...p,
                          tricks: [
                            ...(p.tricks || []),
                            {
                              num: (p.tricks?.length || 0) + 1,
                              q: 'سؤال تريكة جديد؟',
                              a: 'الإجابة النموذجية المختصرة',
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2 py-1 text-[10px] font-bold whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إضافة تريكة</span>
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {(activePage.tricks || []).map((tr, tIdx) => (
                      <div
                        key={tIdx}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 space-y-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={tr.q}
                            onChange={(e) =>
                              updateActivePage((p) => ({
                                ...p,
                                tricks: (p.tricks || []).map((item, idx) =>
                                  idx === tIdx ? { ...item, q: e.target.value } : item
                                ),
                              }))
                            }
                            placeholder="السؤال..."
                            className="flex-1 min-w-0 rounded border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-bold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateActivePage((p) => ({
                                ...p,
                                tricks: (p.tricks || []).filter((_, idx) => idx !== tIdx),
                              }))
                            }
                            className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded"
                            title="حذف التريكة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={tr.a}
                          onChange={(e) =>
                            updateActivePage((p) => ({
                              ...p,
                              tricks: (p.tricks || []).map((item, idx) =>
                                idx === tIdx ? { ...item, a: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="الإجابة..."
                          className="w-full rounded border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] text-emerald-700 dark:text-emerald-300"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Scaled Visual Poster Preview Canvas */}
          {activePage && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-[#071120] p-4 overflow-auto flex flex-col items-center gap-6">
              {(viewLayout === 'all_pages' ? blueprint.pages : [activePage]).map((renderPage) => (
                <div
                  key={`preview_${renderPage.id}`}
                  style={{
                    width: Math.round(activeCanvasDims.width * zoomScale),
                    minHeight: Math.round(activeCanvasDims.minHeight * zoomScale),
                  }}
                  className="relative shrink-0"
                >
                  <div
                    style={{
                      transform: `scale(${zoomScale})`,
                      transformOrigin: 'top right',
                      width: activeCanvasDims.width,
                    }}
                  >
                    <PosterRenderer
                      blueprint={blueprint}
                      page={renderPage}
                      showAnswersInline={showAnswersInline}
                      edition={edition}
                      showQrCode={showQrCode}
                      qrTargetUrl={qrTargetUrl}
                      totalPagesCount={blueprint.pages.length}
                      includeIllustrations={includeIllustrations}
                      pageSize={blueprint.pageSize || pageSize}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Off-Screen Unscaled High-Resolution Export Targets */}
      <div
        aria-hidden="true"
        className="fixed -left-[99999px] top-0 pointer-events-none no-print"
      >
        {blueprint.pages.map((p) => (
          <div key={`export_${p.id}`}>
            <PosterRenderer
              blueprint={blueprint}
              page={p}
              showAnswersInline={showAnswersInline}
              edition={edition}
              showQrCode={showQrCode}
              qrTargetUrl={qrTargetUrl}
              totalPagesCount={blueprint.pages.length}
              includeIllustrations={includeIllustrations}
              pageSize={blueprint.pageSize || pageSize}
              forwardRef={(el) => {
                exportRefs.current[p.id] = el;
              }}
            />
          </div>
        ))}
      </div>

      {/* Multi-Page Print Container (visible ONLY during @media print) */}
      <div className="hidden poster-print-container">
        {blueprint.pages.map((p, idx) => (
          <div key={`print_${p.id}`} className={`poster-print-page ${idx > 0 ? 'print-page-break' : ''}`}>
            <PosterRenderer
              blueprint={blueprint}
              page={p}
              showAnswersInline={showAnswersInline}
              edition={edition}
              showQrCode={showQrCode}
              qrTargetUrl={qrTargetUrl}
              totalPagesCount={blueprint.pages.length}
              includeIllustrations={includeIllustrations}
              pageSize={blueprint.pageSize || pageSize}
            />
          </div>
        ))}
      </div>

      {/* Published Posters Archive (Quick Reload / Delete) */}
      {publishedDecks.length > 0 && (
        <div className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#C89B3C]" />
                <span>البوسترات المنشورة للطلاب والدبلومة ({publishedDecks.length})</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                اضغط على أي بوستر منشور لإعادة تحميله على اللوحة للتعديل أو التصدير من جديد.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {publishedDecks.slice(0, 9).map((deck) => (
              <div
                key={deck.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col justify-between gap-2.5 bg-slate-50/50 dark:bg-slate-900/40"
              >
                <div>
                  <p className="text-[11px] text-slate-500">
                    {deck.subject} · {deck.pageCount} صفحات ·{' '}
                    {deck.audience === 'both' || deck.audience === 'all'
                      ? 'الكل (مدارس + دبلومة)'
                      : deck.audience === 'diploma'
                      ? 'الدبلومة التربوية'
                      : deck.grade}
                  </p>
                  <p className="font-bold text-slate-900 dark:text-white mt-0.5 line-clamp-1">
                    {deck.title}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setBlueprint(deck.blueprint);
                      setTitleInput(deck.title);
                      setSubject(deck.subject);
                      setGrade(deck.grade);
                      setThemeId(deck.blueprint.themeId || 'royal_navy_gold');
                      if (deck.blueprint.edition) setEdition(deck.blueprint.edition);
                      if (deck.blueprint.pageSize) setPageSize(deck.blueprint.pageSize);
                      if (typeof deck.blueprint.includeIllustrations === 'boolean') {
                        setIncludeIllustrations(deck.blueprint.includeIllustrations);
                      }
                      if (deck.blueprint.fidelityMode) setFidelityMode(deck.blueprint.fidelityMode);
                      if (typeof deck.blueprint.showQrCode === 'boolean') {
                        setShowQrCode(deck.blueprint.showQrCode);
                      }
                      if (deck.blueprint.qrTargetUrl) setQrTargetUrl(deck.blueprint.qrTargetUrl);
                      setEditingPublishedId(deck.id);
                      setIsSamplePreview(false);
                      setActivePageIndex(0);
                      notify('info', `تم تحميل البوستر "${deck.title}" على اللوحة.`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>فتح في اللوحة</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deletePublishedPosterDeck(deck.id, deck.title);
                      setPublishedDecks((prev) => prev.filter((x) => x.id !== deck.id));
                      notify('success', `تم حذف البوستر "${deck.title}".`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-600 px-2.5 py-1.5 text-[11px] font-semibold"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Continuous Curriculum Infographic Board Modal */}
      {unifiedCurriculumModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start justify-center p-3 sm:p-5 overflow-y-auto no-print"
          onClick={() => setUnifiedCurriculumModal(null)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl rounded-2xl border border-[#C89B3C]/60 bg-slate-100 dark:bg-[#071120] shadow-2xl overflow-hidden my-4"
          >
            <div className="bg-[#0A192F] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-30 border-b border-[#D4AF37]/50">
              <div className="min-w-0">
                <h4 className="font-display font-bold text-sm sm:text-base text-[#FDE68A] truncate">
                  المنهج المجمّع المتصل: {unifiedCurriculumModal.subject} — {unifiedCurriculumModal.grade}
                </h4>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  {unifiedCurriculumModal.decks.length} إصدارات مدمجة تحت بعضها كلوحة إنفوجرافيك واحدة متصلة
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingUnifiedPng}
                  onClick={async () => {
                    if (!unifiedBoardRef.current) return;
                    setExportingUnifiedPng(true);
                    try {
                      const dataUrl = await toPng(unifiedBoardRef.current, {
                        pixelRatio: 1.5,
                        backgroundColor: '#0A192F',
                        cacheBust: true,
                      });
                      const link = document.createElement('a');
                      link.download = `مذكرة_انفوجرافيك_كاملة_${unifiedCurriculumModal.subject}_${unifiedCurriculumModal.grade}.png`.replace(/\s+/g, '_');
                      link.href = dataUrl;
                      link.click();
                      notify('success', 'تم تنزيل المذكرة كاملة كصورة واحدة طويلة متصلة PNG!');
                    } catch {
                      notify('error', 'تعذر تصدير الصورة الطويلة — يمكنك فتح الكل في اللوحة وتصديره كـ PDF أو ZIP.');
                    } finally {
                      setExportingUnifiedPng(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
                >
                  {exportingUnifiedPng ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{exportingUnifiedPng ? 'جاري التصدير...' : 'تنزيل المذكرة كاملة PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const firstDeck = unifiedCurriculumModal.decks[0];
                    if (firstDeck) {
                      const combinedPages = unifiedCurriculumModal.decks.flatMap((d) => d.blueprint.pages || []);
                      setBlueprint({
                        ...firstDeck.blueprint,
                        title: `المنهج الشامل — ${unifiedCurriculumModal.subject}`,
                        pages: renumberPages(combinedPages),
                      });
                      setUnifiedCurriculumModal(null);
                      setStudioTab('studio');
                      setViewLayout('all_pages');
                      notify('success', 'تم دمج كل صفحات هذا المنهج في الاستوديو للتصدير والطباعة الموحدة!');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-extrabold whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>فتح الكل في اللوحة للتصدير PDF/ZIP</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUnifiedCurriculumModal(null)}
                  className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-x-auto flex justify-center">
              <div ref={unifiedBoardRef} className="origin-top scale-[0.44] sm:scale-[0.72] md:scale-[0.88] lg:scale-100">
                <UnifiedCurriculumPosterBoard
                  grade={unifiedCurriculumModal.grade}
                  subject={unifiedCurriculumModal.subject}
                  stage={unifiedCurriculumModal.stage}
                  decks={unifiedCurriculumModal.decks}
                  edition={edition}
                  showQrCode={showQrCode}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Publish Poster Deck Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setPublishModalOpen(false)}
        >
          <form
            dir="rtl"
            onSubmit={handlePublishPosterDeck}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-600" />
                <span>نشر البوستر مباشرة للطلاب والدبلومة</span>
              </h3>
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold mb-1">النشر متاح لمن؟</label>
              <select
                value={pubAudience}
                onChange={(e) => setPubAudience(e.target.value as PosterTargetAudience)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="school">طلاب المراحل والأقسام ({grade} — {subject})</option>
                <option value="diploma">طلاب الدبلومة التربوية</option>
                <option value="both">جميع الطلاب (المدارس والأقسام + الدبلومة التربوية معاً)</option>
              </select>
            </div>

            {(pubAudience === 'diploma' || pubAudience === 'both' || pubAudience === 'all') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">تخصص الدبلومة (اختياري)</label>
                  <select
                    value={pubDepartmentId}
                    disabled={Boolean(lockedDepartmentId)}
                    onChange={(e) => setPubDepartmentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 disabled:opacity-60"
                  >
                    <option value="">كل تخصصات الدبلومة</option>
                    {diplomaDepartments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">مقرر الدبلومة (اختياري)</label>
                  <select
                    value={pubCourseId}
                    onChange={(e) => setPubCourseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value="">كل المقررات</option>
                    {diplomaCourses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">الوحدة الدراسية (لتنظيم شجرة المنهج)</label>
                <input
                  type="text"
                  value={pubUnit}
                  onChange={(e) => setPubUnit(e.target.value)}
                  placeholder="مثال: الوحدة الأولى"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">اسم الدرس (اختياري)</label>
                <input
                  type="text"
                  value={pubLesson}
                  onChange={(e) => setPubLesson(e.target.value)}
                  placeholder="مثال: الدرس الأول"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 text-[11px] text-slate-600 dark:text-slate-300">
              سيظهر هذا البوستر ({blueprint.pages.length} صفحات) داخل بوابة الطالب ومعرض البوسترات المصوّرة بحيث يمكن للطلاب تصفحه وتنزيله كصور PNG أو طباعته PDF.
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-5 py-2 font-bold disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{publishing ? 'جاري النشر...' : 'تأكيد ونشر البوستر'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Watermarked Multi-Page PDF Booklet Modal */}
      <PosterPdfBookletModal
        open={pdfBookletOpen}
        onClose={() => setPdfBookletOpen(false)}
        availableDecks={publishedDecks}
        singleBlueprint={blueprint}
        defaultWatermark={`${blueprint.teacherName || 'MR. Ahmed Aboo'} · ${blueprint.phonePrimary || '01069128848'}`}
        defaultEdition={edition}
        defaultShowQrCode={showQrCode}
        defaultQrTargetUrl={qrTargetUrl}
        notify={notify}
      />

      {/* Interactive Flashcards Modal */}
      <PosterFlashcardsModal
        open={flashcardsOpen}
        onClose={() => setFlashcardsOpen(false)}
        posterId={editingPublishedId || blueprint.title || 'studio_preview'}
        title={blueprint.title || 'بطاقات المراجعة الذكية'}
        blueprint={blueprint}
        userKey="teacher_studio"
      />

      {/* 5-Minute Quick Quiz Modal */}
      <PosterQuickQuizModal
        open={quizOpen}
        onClose={() => setQuizOpen(false)}
        title={blueprint.title || 'تحدي الـ 5 دقائق'}
        blueprint={blueprint}
      />

      {/* 1-Click Social & WhatsApp Share Pack Modal */}
      {socialPackOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setSocialPackOpen(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden text-xs"
          >
            <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-[#FDE68A]">
                <Share2 className="w-4 h-4 text-[#D4AF37]" />
                <span>باقة النشر والتواصل (تيليجرام · واتساب · فيسبوك)</span>
              </div>
              <button
                type="button"
                onClick={() => setSocialPackOpen(false)}
                className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                منشور ترويجي وتعليمي جاهز للنشر مع الصور عالية الدقة وأبرز النقاط والتريكات ورابط الوصول السريع عبر QR:
              </p>
              <textarea
                readOnly
                rows={9}
                value={socialShareCaption}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(socialShareCaption);
                      if (ok) notify('success', 'تم نسخ نص المنشور والهاشتاجات بنجاح!');
                      else notify('error', 'تعذر النسخ التلقائي — يرجى التحديد والنسخ يدوياً.');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-4 py-2 font-bold whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ المنشور والهاشتاجات</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(socialShareCaption)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 font-bold whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>إرسال عبر واتساب</span>
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSocialPackOpen(false);
                    void handleExportAllZip();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-bold whitespace-nowrap"
                >
                  <FileArchive className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>تنزيل الصور (ZIP)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Repair / Regenerate Single Page Modal */}
      {repairModalOpen && activePage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setRepairModalOpen(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Wrench className="w-4 h-4 text-[#C89B3C]" />
                <span>إعادة إنشاء / إصلاح الصفحة ({activePage.pageNumber}) فقط</span>
              </h3>
              <button type="button" onClick={() => setRepairModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              اكتب وصفاً لما تريد تعديله أو إصلاحه في هذه الصفحة (مثلاً: حوّل المقارنة إلى جدول واضح، أو ركّز على التواريخ بدون حذف)، ولن تتأثر أي صفحة أخرى.
            </p>
            <textarea
              rows={3}
              value={repairInstruction}
              onChange={(e) => setRepairInstruction(e.target.value)}
              placeholder="مثال: أعد تنظيم هذه الصفحة في جدول مقارنة ومخطط خطوات متسلسلة..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepairModalOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => void handleRegenerateActivePage(repairInstruction)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-4 py-2 font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إصلاح الصفحة الآن</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Delete Page Confirmation Modal (no window.confirm) */}
      {deletePageConfirmIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setDeletePageConfirmIndex(null)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-display font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>تأكيد حذف الصفحة ({deletePageConfirmIndex + 1})</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف الصفحة رقم {deletePageConfirmIndex + 1} من هذا الكتيب؟ سيتم إعادة ترقيم الصفحات المتبقية تلقائياً.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletePageConfirmIndex(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePage}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-4 py-2 font-bold hover:bg-rose-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>نعم، احذف الصفحة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <VisualMindMapModal
        open={mindMapOpen}
        onClose={() => setMindMapOpen(false)}
        libraryItems={libraryItems}
        teacherName={teacherName}
        notify={notify}
      />
    </div>
  );
};
