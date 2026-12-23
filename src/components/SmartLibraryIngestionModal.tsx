import React, { useEffect, useRef, useState } from 'react';
import {
  Atom,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Download,
  FileArchive,
  FileText,
  FolderOpen,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Printer,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import JSZip from 'jszip';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import { recognizeHandwrittenNotesBatch } from '../lib/ocrService';
import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  LIBRARY_CONTENT_TYPES,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  type CurriculumIngestionChoiceCandidate,
  type CurriculumIngestionClassification,
  type CurriculumIngestionLessonDraft,
  type CurriculumIngestionResult,
  type DiplomaCourse,
  type DiplomaDepartment,
  type DiplomaDocCategory,
  type DiplomaSource,
  type Group,
  type LibraryItem,
  type PlatformSettings,
  type QuestionBankItem,
  type StageType,
} from '../types';
import {
  POSTER_THEMES,
  type PosterDeckBlueprint,
  type PosterLaunchPrefill,
  type PosterMode,
  type PosterThemeId,
  type PublishedPosterDeck,
} from '../types/poster';
import {
  ingestCurriculumWithAi,
  makeId,
  normalizeArabicCompare,
  saveDiplomaSource,
  saveMultipleLibraryItems,
  savePublishedPosterDeck,
  saveQuestionBankItem,
} from '../services/platformService';
import { DEFAULT_DESIGN_CATALOG_TEMPLATES } from '../types/designCatalog';
import { selectTemplateForTask } from '../services/designCatalogEngine';
import { getPosterCanvasDimensions, PosterRenderer } from './poster/PosterRenderer';
import { ThreeLevelExamGeneratorModal } from './ThreeLevelExamGeneratorModal';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  fileName?: string;
  wordCount?: number;
  suggestions?: string[];
  createdAt: string;
}

export interface SmartContentAutoAssistantProps {
  initialMode?: 'paste_only' | 'chat_atoms';
  variant?: 'modal' | 'inline';
  onClose?: () => void;
  groups: Group[];
  subjects?: string[];
  folders?: string[];
  settings?: PlatformSettings;
  diplomaDepartments?: DiplomaDepartment[];
  diplomaCourses?: DiplomaCourse[];
  onSaved: () => Promise<void>;
  onSavedAndCreateExam: (items: LibraryItem[]) => void;
  onOpenPosterInStudio?: (prefill: PosterLaunchPrefill) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface SmartLibraryIngestionModalProps extends Omit<SmartContentAutoAssistantProps, 'variant'> {
  open: boolean;
  onClose: () => void;
}

const POSTER_MODE_QUICK_OPTIONS: Array<{ id: PosterMode; label: string }> = [
  { id: 'infographic_split', label: 'انفوجرافيك مقارنة وصور' },
  { id: 'final_revision', label: 'مراجعة نهائية شاملة' },
  { id: 'lesson_cards', label: 'بطاقات دروس ملونة' },
  { id: 'exam_sheet', label: 'ورقة امتحان مصورة' },
  { id: 'cover', label: 'غلاف مذكرة وفهرس' },
];

const QUICK_SUMMARY_TYPES = ['ملخص', 'مراجعة', 'شرح', 'أسئلة', 'بنك أسئلة', 'كتاب'] as const;

function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

function defaultSystemForStage(stage: string): string {
  if (stage === 'الدبلومة التربوية (التربوي)') return 'الدبلومة التربوية';
  if (stage === 'المرحلة الثانوية') return 'الثانوية العامة';
  return 'التربية والتعليم';
}

function defaultThemeForStage(stage: string, system: string): PosterThemeId {
  if (stage === 'الدبلومة التربوية (التربوي)') return 'purple_pedagogy';
  if (system === 'الأزهر الشريف') return 'emerald_azhar';
  if (stage === 'المرحلة الابتدائية') return 'sky_crimson_gold';
  return 'royal_navy_gold';
}

function defaultPosterModeForContent(contentType: string, lessonCount: number): PosterMode {
  if (contentType === 'مراجعة') return 'final_revision';
  if (contentType === 'أسئلة' || contentType === 'بنك أسئلة' || contentType === 'واجب') return 'exam_sheet';
  if (lessonCount > 2) return 'lesson_cards';
  return 'infographic_split';
}

function mapContentTypeToDiplomaCategory(contentType: string): DiplomaDocCategory {
  if (contentType === 'مراجعة') return 'revision';
  if (contentType === 'ملخص') return 'summary';
  if (contentType === 'أسئلة' || contentType === 'بنك أسئلة') return 'question_bank_file';
  if (contentType === 'كتاب') return 'book';
  return 'lecture_notes';
}

function buildAutoSummaryBullets(rawText: string): { summary: string; keyConcepts: string[] } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 8);
  const picked = lines.slice(0, 6);
  const summary =
    picked.length > 0
      ? picked.map((l) => `• ${l.slice(0, 140)}`).join('\n')
      : `ملخص تعليمي منسّق (${countWords(rawText)} كلمة).`;
  const keyConcepts = picked
    .slice(0, 5)
    .map((l) => l.replace(/^[•\-\d\.\)\s]+/, '').split(/[:،\-]/)[0].trim())
    .filter((k) => k.length >= 3 && k.length <= 60);
  return { summary, keyConcepts };
}

function classifyTextLocally(
  rawText: string,
  subjectOptions: string[]
): CurriculumIngestionResult {
  const norm = normalizeArabicCompare(rawText);
  const firstLine =
    rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length >= 4)
      ?.slice(0, 80) || '';

  const isDiploma =
    /(تربوي|تربيه|اصول التربيه|علم نفس|منهج|طرق تدريس|تقويم تربوي|فلسفه التربيه|تاريخ التربيه|دبلوم)/.test(
      norm
    );
  const isHistory =
    /(ثانوي|حمله فرنسيه|محمد علي|ثوره 1919|عرابي|سعد زغلول|سنه 1798|1805|1952|الخديوي|السلطان|الدوله العثمانيه|فرعون|بطالمه)/.test(
      norm
    );
  const isSocialStudies =
    /(خريطه|مناخ|تضاريس|خطوط الطول|دوائر العرض|مصر|الوطن العربي|هضب|نهر النيل|البحر المتوسط|البحر الاحمر|قناه السويس|سكان|محافظ|اسيا|اوروبا)/.test(
      norm
    );
  const isArabic =
    /(مبتدا|خبر|فاعل|مفعول|اعراب|نحو|بلاغه|تشبيه|استعاره|كنايه|همزه|كان واخواتها|ان واخواتها|جمع مذكر|نعت|حال|تمييز|بناء الفعل|قصيده|شعر|نصوص)/.test(
      norm
    );

  // Content type / summary kind detection
  let detectedContentType = 'ملخص';
  if (/(مراجعه نهائيه|ليله الامتحان|اهم النقاط|مراجعه عامه|اسئله متوقعه)/.test(norm)) {
    detectedContentType = 'مراجعة';
  } else if (/(اختر الاجابه|صح ام خطا|بم تفسر|ما النتائج|سؤال|امتحان|اجب عن)/.test(norm)) {
    detectedContentType = 'أسئلة';
  } else if (/(ملخص|نقاط اساسيه|خلاصه|اهم التعريفات)/.test(norm)) {
    detectedContentType = 'ملخص';
  } else if (countWords(rawText) > 260) {
    detectedContentType = 'شرح';
  }

  let detectedStage: StageType | null = null;
  let detectedGrade: string | null = null;
  let detectedSystem = 'التربية والتعليم';
  let detectedSubject = subjectOptions[0] || 'اللغة العربية';

  if (/(رابعه|رابع ابتدائي|الصف الرابع)/.test(norm)) {
    detectedStage = 'المرحلة الابتدائية';
    detectedGrade = 'الصف الرابع الابتدائي';
  } else if (/(خامسه|خامس ابتدائي|الصف الخامس)/.test(norm)) {
    detectedStage = 'المرحلة الابتدائية';
    detectedGrade = 'الصف الخامس الابتدائي';
  } else if (/(سادسه|سادس ابتدائي|الصف السادس)/.test(norm)) {
    detectedStage = 'المرحلة الابتدائية';
    detectedGrade = 'الصف السادس الابتدائي';
  } else if (/(اولي اعدادي|اول اعدادي|الصف الاول الاعدادي)/.test(norm)) {
    detectedStage = 'المرحلة الإعدادية';
    detectedGrade = 'الصف الأول الإعدادي';
  } else if (/(تانيه اعدادي|ثاني اعدادي|الصف الثاني الاعدادي)/.test(norm)) {
    detectedStage = 'المرحلة الإعدادية';
    detectedGrade = 'الصف الثاني الإعدادي';
  } else if (/(تالته اعدادي|ثالث اعدادي|الصف الثالث الاعدادي|الشهاده الاعداديه)/.test(norm)) {
    detectedStage = 'المرحلة الإعدادية';
    detectedGrade = 'الصف الثالث الإعدادي';
  } else if (/(اولي ثانوي|اول ثانوي|الصف الاول الثانوي)/.test(norm)) {
    detectedStage = 'المرحلة الثانوية';
    detectedGrade = 'الصف الأول الثانوي';
    detectedSystem = 'الثانوية العامة';
  } else if (/(تانيه ثانوي|ثاني ثانوي|الصف الثاني الثانوي)/.test(norm)) {
    detectedStage = 'المرحلة الثانوية';
    detectedGrade = 'الصف الثاني الثانوي';
    detectedSystem = 'الثانوية العامة';
  } else if (/(تالته ثانوي|ثالث ثانوي|الصف الثالث الثانوي|ثانويه عامه)/.test(norm)) {
    detectedStage = 'المرحلة الثانوية';
    detectedGrade = 'الصف الثالث الثانوي';
    detectedSystem = 'الثانوية العامة';
  }

  if (/(ازهر|الازهر الشريف)/.test(norm)) {
    detectedSystem = 'الأزهر الشريف';
  } else if (/(بكالوريا)/.test(norm)) {
    detectedSystem = 'البكالوريا';
  }

  if (isDiploma && subjectOptions.includes('التربوي')) {
    detectedSubject = 'التربوي';
    detectedStage = detectedStage || 'الدبلومة التربوية (التربوي)';
    detectedGrade =
      detectedGrade || GRADES_BY_STAGE['الدبلومة التربوية (التربوي)'][0];
    detectedSystem = 'الدبلومة التربوية';
  } else if (isHistory && !isSocialStudies) {
    detectedSubject = subjectOptions.includes('التاريخ') ? 'التاريخ' : detectedSubject;
    if (!detectedStage) {
      detectedStage = 'المرحلة الثانوية';
      detectedGrade = 'الصف الثالث الثانوي';
      detectedSystem = 'الثانوية العامة';
    }
  } else if (isSocialStudies) {
    detectedSubject = subjectOptions.includes('الدراسات الاجتماعية')
      ? 'الدراسات الاجتماعية'
      : detectedSubject;
  } else if (isArabic) {
    detectedSubject = subjectOptions.includes('اللغة العربية')
      ? 'اللغة العربية'
      : detectedSubject;
  }

  const lessonMatch = rawText.match(/(?:الدرس\s+(?:الأول|الاول|الثاني|الثالث|الرابع|الخامس|[0-9]+)[^\n:]*)/);
  const unitMatch = rawText.match(/(?:الوحدة\s+(?:الأولى|الاولى|الثانية|الثالثة|الرابعة|[0-9]+)[^\n:]*)/);

  const hasExplicitGrade = Boolean(detectedGrade);
  const finalStage: StageType = detectedStage || 'المرحلة الإعدادية';
  const finalGrade = detectedGrade || GRADES_BY_STAGE[finalStage][0];

  const candidateChoices: CurriculumIngestionChoiceCandidate[] = [];
  if (!hasExplicitGrade) {
    if (detectedSubject === 'الدراسات الاجتماعية') {
      candidateChoices.push(
        {
          label: 'الصف الأول الإعدادي — الدراسات الاجتماعية',
          stage: 'المرحلة الإعدادية',
          grade: 'الصف الأول الإعدادي',
          system: 'التربية والتعليم',
          subject: 'الدراسات الاجتماعية',
        },
        {
          label: 'الصف الثاني الإعدادي — الدراسات الاجتماعية',
          stage: 'المرحلة الإعدادية',
          grade: 'الصف الثاني الإعدادي',
          system: 'التربية والتعليم',
          subject: 'الدراسات الاجتماعية',
        },
        {
          label: 'الصف الرابع الابتدائي — الدراسات الاجتماعية',
          stage: 'المرحلة الابتدائية',
          grade: 'الصف الرابع الابتدائي',
          system: 'التربية والتعليم',
          subject: 'الدراسات الاجتماعية',
        },
        {
          label: 'الصف السادس الابتدائي — الدراسات الاجتماعية',
          stage: 'المرحلة الابتدائية',
          grade: 'الصف السادس الابتدائي',
          system: 'التربية والتعليم',
          subject: 'الدراسات الاجتماعية',
        }
      );
    } else if (detectedSubject === 'التاريخ') {
      candidateChoices.push(
        {
          label: 'الصف الثالث الثانوي — التاريخ (ثانوية عامة)',
          stage: 'المرحلة الثانوية',
          grade: 'الصف الثالث الثانوي',
          system: 'الثانوية العامة',
          subject: 'التاريخ',
        },
        {
          label: 'الصف الأول الثانوي — التاريخ',
          stage: 'المرحلة الثانوية',
          grade: 'الصف الأول الثانوي',
          system: 'الثانوية العامة',
          subject: 'التاريخ',
        },
        {
          label: 'الصف الثالث الإعدادي — الدراسات الاجتماعية (تاريخ)',
          stage: 'المرحلة الإعدادية',
          grade: 'الصف الثالث الإعدادي',
          system: 'التربية والتعليم',
          subject: 'الدراسات الاجتماعية',
        }
      );
    } else {
      candidateChoices.push(
        {
          label: 'الصف الأول الإعدادي — اللغة العربية',
          stage: 'المرحلة الإعدادية',
          grade: 'الصف الأول الإعدادي',
          system: 'التربية والتعليم',
          subject: 'اللغة العربية',
        },
        {
          label: 'الصف السادس الابتدائي — اللغة العربية',
          stage: 'المرحلة الابتدائية',
          grade: 'الصف السادس الابتدائي',
          system: 'التربية والتعليم',
          subject: 'اللغة العربية',
        },
        {
          label: 'الصف الأول الثانوي — اللغة العربية',
          stage: 'المرحلة الثانوية',
          grade: 'الصف الأول الثانوي',
          system: 'الثانوية العامة',
          subject: 'اللغة العربية',
        },
        {
          label: 'الدبلومة التربوية — التربوي',
          stage: 'الدبلومة التربوية (التربوي)',
          grade: 'الدبلومة التربوية العامة (نظام السنة الواحدة)',
          system: 'الدبلومة التربوية',
          subject: 'التربوي',
        }
      );
    }
  }

  const needsClarification = !hasExplicitGrade;
  const lessonTitle =
    lessonMatch?.[0]?.trim() ||
    (firstLine && firstLine.length <= 60 ? firstLine : `ملخص ${detectedSubject}`);
  const autoSummary = buildAutoSummaryBullets(rawText);
  const recommendedPosterMode = defaultPosterModeForContent(detectedContentType, 1) as
    | 'infographic_split'
    | 'final_revision'
    | 'exam_sheet'
    | 'lesson_cards'
    | 'cover';

  return {
    assistantReply: needsClarification
      ? `قرأت النص (${countWords(rawText)} كلمة) وتوقعت أنه "${detectedContentType}" في مادة "${detectedSubject}"، يرجى تأكيد المرحلة والصف المناسب:`
      : `تم تحليل النص تلقائياً: ${finalStage} ← ${finalGrade} · ${detectedSubject} (${detectedContentType}).`,
    classification: {
      stage: finalStage,
      grade: finalGrade,
      system: detectedSystem,
      subject: detectedSubject,
      contentType: detectedContentType,
      folder:
        finalStage === 'الدبلومة التربوية (التربوي)'
          ? 'مذكرات وكتب التربوي'
          : detectedContentType === 'ملخص' || detectedContentType === 'مراجعة'
          ? 'ملخصات ومراجعات'
          : 'المناهج الأساسية',
      recommendedPosterMode,
      summaryKindLabel:
        detectedContentType === 'مراجعة'
          ? 'مراجعة نهائية مصوّرة'
          : detectedContentType === 'أسئلة'
          ? 'امتحان وتدريبات مصوّرة'
          : 'ملخص انفوجرافيك بالصور',
      reasoning: needsClarification
        ? 'النص لا يذكر اسم الصف الدراسي صراحةً — أكّد المرحلة والصف من الاختيارات التالية ليتم تلخيصه وتحويله لصور انفوجرافيك فوراً.'
        : 'تم تحديد المرحلة والصف ونوع الملخص تلقائياً من محتوى النص — أكّد الاختيار للتنفيذ التلقائي الكامل.',
      confidence: needsClarification ? 'low' : 'high',
      needsClarification,
      clarificationQuestion: needsClarification
        ? 'النص ده تبع أي مرحلة وصف دراسي بالضبط؟'
        : undefined,
      candidateChoices,
    },
    lessons: [
      {
        id: makeId('atom'),
        title: lessonTitle,
        unit: unitMatch?.[0]?.trim() || 'الوحدة الأولى',
        lesson: lessonMatch?.[0]?.trim() || lessonTitle,
        lessonOrder: 1,
        summary: autoSummary.summary,
        keyConcepts: autoSummary.keyConcepts,
        extractedText: rawText.trim(),
        suggestedQuestionPrompts: [],
        selected: true,
      },
    ],
    followUpSuggestions: ['تأكيد وتنفيذ الانفوجرافيك والنشر تلقائياً'],
  };
}

export const SmartContentAutoAssistant: React.FC<SmartContentAutoAssistantProps> = ({
  initialMode = 'paste_only',
  variant = 'inline',
  onClose,
  groups,
  subjects,
  folders = [],
  settings,
  diplomaDepartments = [],
  diplomaCourses = [],
  onSaved,
  onSavedAndCreateExam,
  onOpenPosterInStudio,
  notify,
}) => {
  const subjectOptions = Array.from(
    new Set([
      ...(subjects && subjects.length > 0 ? subjects : SUBJECTS),
      ...diplomaCourses.map((c) => c.name).filter(Boolean),
    ])
  );
  const folderOptions = Array.from(
    new Set(['المناهج الأساسية', 'ملخصات ومراجعات', 'كتب ومذكرات', 'مذكرات وكتب التربوي', ...folders])
  );

  const [viewMode, setViewMode] = useState<'paste_only' | 'chat_atoms'>(initialMode);
  const [mobilePane, setMobilePane] = useState<'chat' | 'atoms'>('chat');

  // Step 1/2/3 State in Auto-Pipeline Mode
  const [pasteText, setPasteText] = useState('');
  const [pasteStep, setPasteStep] = useState<'input' | 'classified' | 'completed'>('input');
  const [showManualTrackOverride, setShowManualTrackOverride] = useState(false);
  const [clarificationResolved, setClarificationResolved] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const voiceRecRef = useRef<{ stop: () => void } | null>(null);
  const pasteImageInputRef = useRef<HTMLInputElement | null>(null);
  const pasteFileInputRef = useRef<HTMLInputElement | null>(null);

  // Chat Mode State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_msg',
      role: 'assistant',
      text:
        'أهلاً بك يا أستاذ! أرسل أي نص أو ارفع ملف PDF / Word / صورة وسأقرأه، وأحدد المرحلة والصف ونوع الملخص تلقائياً، ثم عند تأكيدك أحوّله لصورة انفوجرافيك وألخصه وأنشره للمرحلة بضغطة واحدة.',
      suggestions: [
        'الصق نصاً واكتب: هذا النص تبع الدرس الأول',
        'قسّم الملف المرفوع إلى دروس ذرية منفصلة',
        'صنّف هذا المحتوى ضمن الدبلومة التربوية (التربوي)',
      ],
      createdAt: new Date().toISOString(),
    },
  ]);

  const [composerText, setComposerText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    fileName: string;
    fileMime: string;
    extractedText: string;
  } | null>(null);
  const [extractingFile, setExtractingFile] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Auto-pipeline settings
  const [autoGenerateInfographic, setAutoGenerateInfographic] = useState(true);
  const [autoSaveToLibrary, setAutoSaveToLibrary] = useState(true);
  const [autoExtractQuestions, setAutoExtractQuestions] = useState(false);
  const [selectedPosterMode, setSelectedPosterMode] = useState<PosterMode>('infographic_split');
  const [selectedPosterTheme, setSelectedPosterTheme] = useState<PosterThemeId>('royal_navy_gold');
  const [diplomaDepartmentId, setDiplomaDepartmentId] = useState<string>(
    diplomaDepartments[0]?.id || 'dept_general'
  );
  const [pipelinePhaseText, setPipelinePhaseText] = useState<string>('');

  // Completed execution result state
  const [savedLibraryResult, setSavedLibraryResult] = useState<LibraryItem[]>([]);
  const [savedDiplomaSource, setSavedDiplomaSource] = useState<DiplomaSource | null>(null);
  const [generatedBlueprint, setGeneratedBlueprint] = useState<PosterDeckBlueprint | null>(null);
  const [publishedPosterDeck, setPublishedPosterDeck] = useState<PublishedPosterDeck | null>(null);
  const [extractedBankCount, setExtractedBankCount] = useState<number>(0);
  const [threeLevelModalOpen, setThreeLevelModalOpen] = useState(false);
  const [activePreviewPageIndex, setActivePreviewPageIndex] = useState(0);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const posterPreviewRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [classification, setClassification] = useState<CurriculumIngestionClassification>({
    stage: 'المرحلة الإعدادية',
    grade: GRADES_BY_STAGE['المرحلة الإعدادية'][0],
    system: 'التربية والتعليم',
    subject: subjectOptions[0] || 'اللغة العربية',
    contentType: 'ملخص',
    folder: 'ملخصات ومراجعات',
    recommendedPosterMode: 'infographic_split',
    summaryKindLabel: 'ملخص انفوجرافيك بالصور',
    reasoning: '',
  });
  const [lessons, setLessons] = useState<CurriculumIngestionLessonDraft[]>([]);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [sharedWithStudents, setSharedWithStudents] = useState(true);
  const [targetGroupIds, setTargetGroupIds] = useState<string[]>([]);
  const [lastFileMeta, setLastFileMeta] = useState<{ fileName: string; fileMime: string }>({
    fileName: '',
    fileMime: '',
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastFullRawTextRef = useRef<string>('');

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, analyzing]);

  useEffect(() => {
    return () => {
      try {
        voiceRecRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const syncPosterDefaultsFromClassification = (cls: CurriculumIngestionClassification, lessonCount: number) => {
    const recMode =
      cls.recommendedPosterMode || defaultPosterModeForContent(cls.contentType, lessonCount);
    setSelectedPosterMode(recMode);
    setSelectedPosterTheme(defaultThemeForStage(cls.stage, cls.system));
    setAutoExtractQuestions(
      cls.contentType === 'أسئلة' || cls.contentType === 'بنك أسئلة' || cls.contentType === 'مراجعة'
    );
  };

  const handleReset = () => {
    setPasteText('');
    lastFullRawTextRef.current = '';
    setPasteStep('input');
    setShowManualTrackOverride(false);
    setClarificationResolved(false);
    setSavedLibraryResult([]);
    setSavedDiplomaSource(null);
    setGeneratedBlueprint(null);
    setPublishedPosterDeck(null);
    setExtractedBankCount(0);
    setActivePreviewPageIndex(0);
    setPipelinePhaseText('');
    setMessages([
      {
        id: makeId('msg'),
        role: 'assistant',
        text: 'تم بدء جلسة جديدة! أرسل نصاً كتابياً أو ارفع ملفاً لتحديد مرحلته وتلخيصه وتحويله لانفوجرافيك تلقائياً.',
        suggestions: [
          'النص التالي تبع الدرس الأول',
          'قسّم الملف المرفوع إلى عدة دروس ذرية',
        ],
        createdAt: new Date().toISOString(),
      },
    ]);
    setComposerText('');
    setPendingAttachment(null);
    setLessons([]);
    setExpandedLessonId(null);
    setSharedWithStudents(true);
    setTargetGroupIds([]);
    setLastFileMeta({ fileName: '', fileMime: '' });
    setClassification({
      stage: 'المرحلة الإعدادية',
      grade: GRADES_BY_STAGE['المرحلة الإعدادية'][0],
      system: 'التربية والتعليم',
      subject: subjectOptions[0] || 'اللغة العربية',
      contentType: 'ملخص',
      folder: 'ملخصات ومراجعات',
      recommendedPosterMode: 'infographic_split',
      summaryKindLabel: 'ملخص انفوجرافيك بالصور',
      reasoning: '',
    });
  };

  // ---------- Paste & File Capture Helpers ----------
  const handleGrabClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        notify('info', 'اضغط مطولاً داخل المربع واختر "لصق" (Paste).');
        return;
      }
      const clipText = await navigator.clipboard.readText();
      if (!clipText || !clipText.trim()) {
        notify('info', 'الحافظة فارغة حالياً — انسخ أي نص أولاً ثم اضغط لصق.');
        return;
      }
      setPasteText((prev) => (prev.trim() ? `${prev.trim()}\n\n${clipText.trim()}` : clipText.trim()));
      setPasteStep('input');
      notify('success', `تم إمساك النص ولصقه (${countWords(clipText)} كلمة).`);
    } catch {
      notify('info', 'المتصفح يتطلب اللصق المباشر داخل الخانة (Ctrl+V أو الضغط المطول -> لصق).');
    }
  };

  const handleGrabImageText = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractingFile(true);
    try {
      let grabbed = '';
      if (navigator.onLine) {
        try {
          const formData = new FormData();
          formData.append('file', file);
          const headers = await getAuthHeader();
          const resp = await fetch('/api/library/extract', {
            method: 'POST',
            headers,
            body: formData,
          });
          if (resp.ok) {
            const data = await safeParseJsonResponse<{ extractedText?: string }>(resp);
            grabbed = (data.extractedText || '').trim();
          }
        } catch {
          // fallback to client Tesseract OCR
        }
      }
      if (!grabbed) {
        const ocrRes = await recognizeHandwrittenNotesBatch(
          [{ id: makeId('ocr'), file, rotationDegrees: 0, enhanceHandwriting: true }],
          'ara',
          () => {}
        );
        grabbed = (ocrRes[0]?.text || '').trim();
      }
      if (!grabbed) {
        notify('info', 'لم يُعثر على نص واضح في الصورة — جرّب صورة أوضح أو الصق النص يدوياً.');
        return;
      }
      setLastFileMeta({ fileName: file.name, fileMime: file.type });
      setPasteText((prev) => (prev.trim() ? `${prev.trim()}\n\n${grabbed}` : grabbed));
      setPasteStep('input');
      notify('success', `تم إمساك النص من الصورة (${countWords(grabbed)} كلمة).`);
    } catch {
      notify('error', 'تعذر قراءة النص من الصورة.');
    } finally {
      setExtractingFile(false);
    }
  };

  const handleGrabDocumentText = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const headers = await getAuthHeader();
      const resp = await fetch('/api/library/extract', {
        method: 'POST',
        headers,
        body: formData,
      });
      const rawBody = await resp.text();
      let data: { extractedText?: string; warning?: string; error?: string } = {};
      try {
        data = JSON.parse(rawBody) as { extractedText?: string; warning?: string; error?: string };
      } catch {
        data = { error: !resp.ok ? `تعذر قراءة الملف (HTTP ${resp.status}).` : undefined };
      }
      if (!resp.ok) {
        notify('error', data.error || 'تعذر قراءة الملف.');
        return;
      }
      const grabbed = (data.extractedText || '').trim();
      if (!grabbed) {
        notify('info', data.warning || 'لم يُعثر على نص داخل الملف.');
        return;
      }
      setLastFileMeta({ fileName: file.name, fileMime: file.type });
      setPasteText((prev) => (prev.trim() ? `${prev.trim()}\n\n${grabbed}` : grabbed));
      setPasteStep('input');
      notify('success', `تم استخراج النص من "${file.name}" (${countWords(grabbed)} كلمة) — اضغط تحليل للمتابعة.`);
    } catch {
      notify('error', 'فشل استخراج النص من الملف.');
    } finally {
      setExtractingFile(false);
    }
  };

  const handleToggleVoiceGrab = () => {
    if (listeningVoice && voiceRecRef.current) {
      voiceRecRef.current.stop();
      setListeningVoice(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      notify('info', 'متصفحك لا يدعم الإملاء الصوتي المباشر؛ استخدم اللصق أو الكاميرا.');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'ar-EG';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        let added = '';
        for (let i = 0; i < ev.results.length; i++) {
          const t = ev.results[i]?.[0]?.transcript || '';
          if (t) added += `${t} `;
        }
        if (added.trim()) {
          setPasteText((prev) => (prev.trim() ? `${prev.trim()} ${added.trim()}` : added.trim()));
        }
      };
      rec.onerror = () => setListeningVoice(false);
      rec.onend = () => setListeningVoice(false);
      voiceRecRef.current = rec;
      rec.start();
      setListeningVoice(true);
    } catch {
      setListeningVoice(false);
    }
  };

  const handleAnalyzePasteText = async () => {
    const clean = pasteText.trim();
    if (clean.length < 15) {
      notify('error', 'الصق نصاً كتابياً أو ارفع ملفاً (15 حرفاً على الأقل) ليتم تحليله تلقائياً.');
      return;
    }
    lastFullRawTextRef.current = clean;
    setAnalyzing(true);
    setClarificationResolved(false);
    setShowManualTrackOverride(false);
    try {
      let result: CurriculumIngestionResult;
      try {
        result = await ingestCurriculumWithAi({
          rawText: clean,
          instruction:
            'اقرأ هذا النص وحدد تلقائياً: (1) المرحلة والصف الدراسي والمادة، (2) نوع الملخص/المحتوى (ملخص أو مراجعة أو شرح أو أسئلة) وأنسب وضع بوستر انفوجرافيك، (3) لخّص النص في نقاط منظمة وأهم المفاهيم. إذا كان الصف غير مذكور صراحةً اقترح خيارات candidateChoices لتأكيد المعلم بنقرة واحدة.',
          fileName: lastFileMeta.fileName || undefined,
          availableSubjects: subjectOptions,
        });
      } catch {
        result = classifyTextLocally(clean, subjectOptions);
      }

      setClassification(result.classification);
      const nextLessons = (result.lessons || []).map((l) => ({
        ...l,
        extractedText: l.extractedText?.trim() ? l.extractedText : clean,
        selected: true,
      }));
      setLessons(nextLessons);
      syncPosterDefaultsFromClassification(result.classification, nextLessons.length);
      setClarificationResolved(!result.classification.needsClarification);
      setPasteStep('classified');
    } finally {
      setAnalyzing(false);
    }
  };

  const applyCandidateChoice = (choice: CurriculumIngestionChoiceCandidate) => {
    setClassification((prev) => {
      const next: CurriculumIngestionClassification = {
        ...prev,
        stage: choice.stage,
        grade: choice.grade,
        system: choice.system,
        subject: choice.subject,
        folder:
          choice.stage === 'الدبلومة التربوية (التربوي)'
            ? 'مذكرات وكتب التربوي'
            : prev.folder || 'ملخصات ومراجعات',
        needsClarification: false,
        confidence: 'high',
      };
      syncPosterDefaultsFromClassification(next, lessons.length);
      return next;
    });
    if (choice.unit || choice.lesson) {
      setLessons((prev) =>
        prev.map((l, idx) =>
          idx === 0
            ? {
                ...l,
                unit: choice.unit || l.unit,
                lesson: choice.lesson || l.lesson,
                title: choice.lesson || l.title,
              }
            : l
        )
      );
    }
    setClarificationResolved(true);
  };

  const runAnalysis = async (opts: {
    rawText?: string;
    instruction?: string;
    fileName?: string;
    userDisplayBubble: string;
  }) => {
    setAnalyzing(true);
    const userMsg: ChatMessage = {
      id: makeId('u'),
      role: 'user',
      text: opts.userDisplayBubble,
      fileName: opts.fileName,
      wordCount: opts.rawText ? countWords(opts.rawText) : undefined,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const historyForApi = messages
        .filter((m) => m.id !== 'welcome_msg')
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      let result: CurriculumIngestionResult;
      try {
        result = await ingestCurriculumWithAi({
          rawText: opts.rawText,
          instruction: opts.instruction,
          fileName: opts.fileName || lastFileMeta.fileName || undefined,
          availableSubjects: subjectOptions,
          currentClassification: lessons.length > 0 ? classification : undefined,
          previousLessons: lessons.length > 0 ? lessons : undefined,
          chatHistory: historyForApi,
        });
      } catch {
        result = classifyTextLocally(opts.rawText || opts.instruction || '', subjectOptions);
      }

      if (opts.rawText && opts.rawText.trim()) {
        lastFullRawTextRef.current = opts.rawText.trim();
      }
      setClassification(result.classification);
      const nextLessons = (result.lessons || []).map((l) => ({
        ...l,
        extractedText:
          l.extractedText?.trim() &&
          (result.lessons.length > 1 ||
            !opts.rawText ||
            l.extractedText.trim().length >= opts.rawText.trim().length * 0.6)
            ? l.extractedText
            : opts.rawText || l.extractedText || '',
        selected: true,
      }));
      setLessons(nextLessons);
      syncPosterDefaultsFromClassification(result.classification, nextLessons.length);
      if (nextLessons.length === 1) {
        setExpandedLessonId(nextLessons[0].id);
      }

      const aiMsg: ChatMessage = {
        id: makeId('a'),
        role: 'assistant',
        text: result.assistantReply,
        suggestions: result.followUpSuggestions,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobilePane('atoms');
      }
    } catch (err) {
      const msg = formatUserError(err, 'تعذر تحليل النص عبر المساعد الذكي.');
      notify('error', msg);
      setMessages((prev) => [
        ...prev,
        {
          id: makeId('err'),
          role: 'assistant',
          text: `حدث خطأ أثناء التحليل: ${msg}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setExtractingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const headers = await getAuthHeader();
      const resp = await fetch('/api/library/extract', {
        method: 'POST',
        headers,
        body: formData,
      });
      const rawBody = await resp.text();
      let data: {
        extractedText?: string;
        warning?: string;
        error?: string;
        fileName?: string;
        fileMime?: string;
      } = {};
      try {
        data = JSON.parse(rawBody) as typeof data;
      } catch {
        data = { error: !resp.ok ? `تعذر قراءة الملف المرفق (HTTP ${resp.status}).` : undefined };
      }
      if (!resp.ok) {
        notify('error', data.error || 'تعذر قراءة الملف المرفق.');
        return;
      }

      const text = (data.extractedText || '').trim();
      if (!text) {
        notify('info', data.warning || 'لم يتم العثور على نص داخل الملف.');
        return;
      }

      const fName = data.fileName || file.name;
      const fMime = data.fileMime || file.type;
      setLastFileMeta({ fileName: fName, fileMime: fMime });

      const userNote = composerText.trim();
      setComposerText('');
      setPendingAttachment(null);

      await runAnalysis({
        rawText: text,
        instruction:
          userNote ||
          'اقرأ محتوى هذا الملف بالكامل، وحدد المسار الدراسي ونوع الملخص تلقائياً، وقسّمه إلى ذرات دروس منظمة إذا احتوى على أكثر من درس.',
        fileName: fName,
        userDisplayBubble: userNote
          ? `${userNote}\n📎 مرفق: ${fName}`
          : `📎 رفع ملف للتحليل والتصنيف التلقائي: ${fName}`,
      });
    } catch {
      notify('error', 'فشل الاتصال بالخادم لاستخراج نص الملف.');
    } finally {
      setExtractingFile(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? composerText).trim();
    if (!text && !pendingAttachment) return;
    if (analyzing || extractingFile) return;

    if (!overrideText) {
      setComposerText('');
    }
    const attach = pendingAttachment;
    setPendingAttachment(null);

    if (attach) {
      await runAnalysis({
        rawText: attach.extractedText,
        instruction: text || 'صنّف هذا المحتوى وحدد مساره والدرس التابع له.',
        fileName: attach.fileName,
        userDisplayBubble: text ? `${text}\n📎 مرفق: ${attach.fileName}` : `📎 ${attach.fileName}`,
      });
      return;
    }

    const hasExistingDraft = lessons.length > 0;
    const isShortCommand = hasExistingDraft && text.length < 180 && !text.includes('\n\n');

    await runAnalysis({
      rawText: isShortCommand ? undefined : text,
      instruction: text,
      userDisplayBubble: text,
    });
  };

  const buildLibraryItemsFromDraft = (): LibraryItem[] => {
    const selectedLessons = lessons.filter((l) => l.selected !== false);
    const now = new Date().toISOString();
    return selectedLessons.map((l) => {
      const conceptsLine =
        l.keyConcepts && l.keyConcepts.length > 0
          ? `أهم المفاهيم: ${l.keyConcepts.join(' · ')}`
          : '';
      const combinedDesc = [l.summary, conceptsLine].filter(Boolean).join('\n');
      return {
        id: makeId('lib'),
        title: l.title.trim() || l.lesson.trim() || `ملخص ${classification.subject}`,
        stage: classification.stage,
        grade: classification.grade,
        system: classification.system,
        subject: classification.subject,
        unit: l.unit.trim(),
        lesson: l.lesson.trim(),
        contentType: classification.contentType,
        folder: classification.folder.trim() || 'ملخصات ومراجعات',
        description: combinedDesc.slice(0, 1200),
        extractedText: l.extractedText.trim() || pasteText.trim(),
        fileName: lastFileMeta.fileName || undefined,
        fileMime: lastFileMeta.fileMime || undefined,
        sharedWithStudents,
        targetGroupIds: sharedWithStudents ? targetGroupIds : [],
        createdAt: now,
      };
    });
  };

  const handleExecuteAutoPipeline = async (opts?: {
    andCreateExam?: boolean;
    forceSkipPoster?: boolean;
  }) => {
    const itemsToSave = buildLibraryItemsFromDraft();
    if (itemsToSave.length === 0) {
      notify('error', 'يرجى تحديد درس واحد على الأقل للتنفيذ.');
      return;
    }

    const shouldSaveLibrary = autoSaveToLibrary || opts?.andCreateExam;
    const shouldBuildPoster = !opts?.forceSkipPoster && autoGenerateInfographic && !opts?.andCreateExam;
    const isDiplomaStage = classification.stage === 'الدبلومة التربوية (التربوي)';
    const primaryLesson = lessons.find((l) => l.selected !== false) || lessons[0];
    const combinedRawTextDraft = itemsToSave
      .map((item, idx) => {
        const header =
          itemsToSave.length > 1
            ? `### ${idx + 1}. ${item.lesson || item.title} (${item.unit || ''})\n`
            : '';
        const summaryPart = item.description ? `ملخص مركز:\n${item.description}\n\n` : '';
        return `${header}${summaryPart}${item.extractedText}`;
      })
      .join('\n\n')
      .trim();
    const fullUploadedFallback = (lastFullRawTextRef.current || pasteText || '').trim();
    const combinedRawText =
      fullUploadedFallback.length > combinedRawTextDraft.length * 1.25
        ? fullUploadedFallback
        : combinedRawTextDraft;

    setSaving(true);
    setClarificationResolved(true);
    setPipelinePhaseText('١/٣ جاري حفظ الملخص والمحتوى داخل المرحلة والصف...');

    let finalSavedItems: LibraryItem[] = [];
    let createdDiplomaSource: DiplomaSource | null = null;
    let composedBlueprint: PosterDeckBlueprint | null = null;
    let savedDeck: PublishedPosterDeck | null = null;
    let savedBankQCount = 0;

    try {
      // Step 1: Save to Library (+ Diploma Sources automatically if Diploma stage)
      if (shouldSaveLibrary) {
        await saveMultipleLibraryItems(itemsToSave);
        finalSavedItems = itemsToSave;

        if (isDiplomaStage) {
          const deptObj = diplomaDepartments.find((d) => d.id === diplomaDepartmentId);
          const courseObj =
            diplomaCourses.find((c) => c.name === classification.subject) ||
            diplomaCourses.find((c) => c.departmentIds?.includes(diplomaDepartmentId));
          const nowIso = new Date().toISOString();
          const diplomaSource: DiplomaSource = {
            id: makeId('dip_src'),
            title: primaryLesson?.title || itemsToSave[0].title,
            departmentId: diplomaDepartmentId || deptObj?.id || 'dept_general',
            departmentName: deptObj?.name || 'القسم التربوي العام',
            courseId: courseObj?.id,
            courseName: courseObj?.name || classification.subject || 'التربوي',
            bookName: itemsToSave[0].unit || 'مذكرات الدبلومة التربوية',
            folderSection: classification.folder || 'مذكرات وكتب التربوي',
            lessonName: primaryLesson?.lesson || itemsToSave[0].lesson || '',
            docCategory: mapContentTypeToDiplomaCategory(classification.contentType),
            extractedText: combinedRawText,
            fileName: lastFileMeta.fileName || undefined,
            fileMime: lastFileMeta.fileMime || undefined,
            summary: primaryLesson?.summary || '',
            focusPoints: (primaryLesson?.keyConcepts || []).slice(0, 6).map((kc, kIdx) => ({
              id: makeId('fp'),
              title: kc,
              detail: primaryLesson?.summary || kc,
              importance: kIdx < 2 ? 'critical' : 'high',
            })),
            approvalStatus: 'approved',
            approvedForExams: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await saveDiplomaSource(diplomaSource);
          createdDiplomaSource = diplomaSource;
        }
      }

      // Step 2: Compose Infographic Posters & Auto-Publish
      if (shouldBuildPoster) {
        setPipelinePhaseText('٢/٣ جاري تحويل النص إلى بوسترات وصور انفوجرافيك مطابقة لقوالبك...');
        const authHeader = await getAuthHeader();
        const teacherName = settings?.teacherName || 'MR. Ahmed Aboo';
        const phonePrimary = settings?.phones?.[0] || '01069128848';
        const phoneSecondary = settings?.phones?.[1] || '01120296310';
        const deckTitle =
          primaryLesson?.title ||
          itemsToSave[0]?.title ||
          `${classification.contentType} ${classification.subject}`;

        const outType =
          selectedPosterMode === 'final_revision'
            ? 'final_revision'
            : selectedPosterMode === 'lesson_cards'
            ? 'lesson_explanation'
            : selectedPosterMode === 'exam_sheet'
            ? 'exam'
            : 'infographic';
        const matchedCatalog = selectTemplateForTask(DEFAULT_DESIGN_CATALOG_TEMPLATES, {
          outputType: outType,
          stage: classification.stage,
          system: classification.system,
          subject: classification.subject,
        });

        const composeResp = await fetch('/api/poster-studio/compose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeader },
          body: JSON.stringify({
            text: combinedRawText,
            mode: selectedPosterMode,
            title: deckTitle,
            subject: classification.subject,
            grade: isDiplomaStage ? 'الدبلومة التربوية' : classification.grade,
            stage: classification.stage,
            term: 'الترم الأول 2026 / 2027',
            teacherName,
            teacherSubtitle: isDiplomaStage
              ? `مقرر ${classification.subject} — الدبلومة التربوية`
              : `معلم ${classification.subject}`,
            phonePrimary,
            phoneSecondary,
            themeId: selectedPosterTheme,
            includeAnswerKey: true,
            fidelityMode: 'light_rephrase',
            density: 'balanced',
            pageSize: 'a4_portrait',
            includeIllustrations: true,
            catalogTemplateId: matchedCatalog.template.id,
            catalogTemplateName: matchedCatalog.template.name,
            templatePromptInstructions: matchedCatalog.template.promptInstructions || '',
          }),
        });

        const composeData = await safeParseJsonResponse<{
          blueprint?: PosterDeckBlueprint;
          error?: string;
        }>(composeResp);
        if (composeResp.ok && composeData.blueprint && composeData.blueprint.pages?.length > 0) {
          composedBlueprint = composeData.blueprint;
          setPipelinePhaseText('٣/٣ جاري نشر صور الانفوجرافيك تلقائياً في بوابة المرحلة المختارة...');
          const nowIso = new Date().toISOString();
          const courseObj = diplomaCourses.find((c) => c.name === classification.subject);
          const deckToPublish: PublishedPosterDeck = {
            id: makeId('poster'),
            title: (deckTitle || composedBlueprint.title || 'ملخص انفوجرافيك').slice(0, 200),
            subject: composedBlueprint.subject || classification.subject,
            stage: classification.stage,
            grade: isDiplomaStage ? 'الدبلومة التربوية' : classification.grade,
            term: composedBlueprint.term || 'الترم الأول 2026 / 2027',
            unit: primaryLesson?.unit || undefined,
            lesson: primaryLesson?.lesson || undefined,
            audience: isDiplomaStage ? 'diploma' : 'school',
            departmentId: isDiplomaStage ? diplomaDepartmentId || 'dept_general' : undefined,
            courseId: isDiplomaStage ? courseObj?.id : undefined,
            groupIds: sharedWithStudents ? targetGroupIds : [],
            sharedWithStudents: !isDiplomaStage && sharedWithStudents,
            sharedWithDiploma: isDiplomaStage,
            blueprint: composedBlueprint,
            pageCount: composedBlueprint.pages.length,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          savedDeck = await savePublishedPosterDeck(deckToPublish);
        } else {
          notify(
            'info',
            composeData.error || 'تم حفظ الملخص في المكتبة بنجاح، لكن تعذر تصميم الانفوجرافيك الآن.'
          );
        }
      }

      // Step 3 (Optional): Extract questions into Question Bank
      if (autoExtractQuestions && !opts?.andCreateExam && combinedRawText.length >= 25) {
        setPipelinePhaseText('جاري استخراج الأسئلة التدريبية وإضافتها لبنك الأسئلة...');
        try {
          const authHeader = await getAuthHeader();
          const qResp = await fetch('/api/ai/extract-questions-from-text', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeader },
            body: JSON.stringify({
              rawText: combinedRawText,
              grade: classification.grade,
              subject: classification.subject,
            }),
          });
          if (qResp.ok) {
            const qData = await safeParseJsonResponse<{
              questions?: Array<{
                type?: string;
                prompt?: string;
                options?: string[];
                correctAnswer?: string;
                explanation?: string;
                difficulty?: string;
                skill?: string;
                lesson?: string;
                points?: number;
              }>;
            }>(qResp);
            const list = (qData.questions || []).slice(0, 15);
            for (const q of list) {
              if (!q.prompt) continue;
              const diff: 'easy' | 'medium' | 'hard' =
                q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium';
              await saveQuestionBankItem({
                id: makeId('qb'),
                prompt: q.prompt,
                type: (q.type || 'اختر الإجابة الصحيحة') as QuestionBankItem['type'],
                options: Array.isArray(q.options) ? q.options : [],
                correctAnswer: q.correctAnswer || '',
                explanation: q.explanation || '',
                grade: classification.grade,
                subject: classification.subject,
                unit: primaryLesson?.unit || '',
                lesson: q.lesson || primaryLesson?.lesson || '',
                skill: q.skill || 'الفهم والاستيعاب',
                points: Number(q.points) || 1,
                difficulty: diff,
                sourceTitle: primaryLesson?.title || itemsToSave[0].title,
                createdAt: new Date().toISOString(),
              });
              savedBankQCount++;
            }
          }
        } catch {
          // non-fatal
        }
      }

      await onSaved();

      setSavedLibraryResult(finalSavedItems);
      setSavedDiplomaSource(createdDiplomaSource);
      setGeneratedBlueprint(composedBlueprint);
      setPublishedPosterDeck(savedDeck);
      setExtractedBankCount(savedBankQCount);
      setActivePreviewPageIndex(0);

      if (opts?.andCreateExam) {
        onSavedAndCreateExam(finalSavedItems.length > 0 ? finalSavedItems : itemsToSave);
        return;
      }

      if (composedBlueprint) {
        setPasteStep('completed');
        notify(
          'success',
          `تم التنفيذ التلقائي بنجاح: حفظ الملخص في (${classification.grade}) + تصميم ونشر ${composedBlueprint.pages.length} بوستر انفوجرافيك للطلاب!`
        );
      } else {
        notify(
          'success',
          `تم حفظ ${finalSavedItems.length} ${finalSavedItems.length === 1 ? 'محتوى' : 'ذرات دروس'} في (${classification.grade} · ${classification.subject}).`
        );
        if (variant === 'modal' && onClose && viewMode === 'chat_atoms') {
          onClose();
        } else {
          setPasteStep('completed');
        }
      }
    } catch (err) {
      notify('error', formatUserError(err, 'حدث خطأ أثناء تنفيذ الحفظ والنشر التلقائي.'));
    } finally {
      setSaving(false);
      setPipelinePhaseText('');
    }
  };

  const handleExportPreviewPng = async () => {
    if (!generatedBlueprint) return;
    const page = generatedBlueprint.pages[activePreviewPageIndex] || generatedBlueprint.pages[0];
    if (!page) return;
    const node = posterPreviewRefs.current[page.id];
    if (!node) {
      notify('error', 'تعذر تجهيز لوحة التصدير، جرّب فتح البوستر في الاستوديو.');
      return;
    }
    setExportingPng(true);
    try {
      const dims = getPosterCanvasDimensions(generatedBlueprint.pageSize);
      const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true, width: dims.width });
      const link = document.createElement('a');
      link.download = `${(generatedBlueprint.title || 'infographic').replace(/[^\w\u0600-\u06FF-]+/g, '_')}_p${page.pageNumber}.png`;
      link.href = dataUrl;
      link.click();
      notify('success', `تم تنزيل الصفحة ${page.pageNumber} بصيغة PNG عالية الدقة.`);
    } catch {
      notify('error', 'حدث خطأ أثناء تصدير الصورة.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleExportAllPreviewZip = async () => {
    if (!generatedBlueprint || generatedBlueprint.pages.length === 0) return;
    setExportingZip(true);
    try {
      const zip = new JSZip();
      const folderName = (generatedBlueprint.title || 'mr_aboo_infographics').replace(
        /[^\w\u0600-\u06FF-]+/g,
        '_'
      );
      const dims = getPosterCanvasDimensions(generatedBlueprint.pageSize);
      for (const p of generatedBlueprint.pages) {
        const node = posterPreviewRefs.current[p.id];
        if (!node) continue;
        const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true, width: dims.width });
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          zip.file(`${folderName}_page_${String(p.pageNumber).padStart(2, '0')}.png`, base64, {
            base64: true,
          });
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${folderName}_posters.zip`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', `تم تنزيل ${generatedBlueprint.pages.length} بوسترات في ملف ZIP واحد.`);
    } catch {
      notify('error', 'تعذر إنشاء أرشيف الصور ZIP.');
    } finally {
      setExportingZip(false);
    }
  };

  const selectedLessonsCount = lessons.filter((l) => l.selected !== false).length;
  const totalWords = lessons
    .filter((l) => l.selected !== false)
    .reduce((acc, l) => acc + countWords(l.extractedText), 0);
  const primaryLessonDraft = lessons.find((l) => l.selected !== false) || lessons[0];
  const isDiplomaSelected = classification.stage === 'الدبلومة التربوية (التربوي)';
  const currentPreviewPage =
    generatedBlueprint?.pages[activePreviewPageIndex] || generatedBlueprint?.pages[0];

  return (
    <div
      className={
        variant === 'modal'
          ? 'w-full max-w-5xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl flex flex-col overflow-hidden'
          : 'w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-sm flex flex-col overflow-hidden'
      }
    >
      {/* Top Bar */}
      <div className="px-4 sm:px-6 py-3.5 bg-[#0A192F] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#C89B3C]/20 border border-[#C89B3C]/50 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-display font-bold truncate">
              المساعد التلقائي للملفات والنصوص (تصنيف + تلخيص + صور انفوجرافيك)
            </h3>
            <p className="text-[11px] text-slate-300 truncate">
              أضف النص أو الملف ← يحدد المرحلة والصف والملخص ← أكّد ← يلخّص ويصمّم صور الانفوجرافيك وينشرها تلقائياً
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-white/10 p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('paste_only')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                viewMode === 'paste_only' ? 'bg-[#C89B3C] text-[#0A192F]' : 'text-slate-200 hover:text-white'
              }`}
            >
              المساعد السريع التلقائي
            </button>
            <button
              type="button"
              onClick={() => setViewMode('chat_atoms')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                viewMode === 'chat_atoms' ? 'bg-[#C89B3C] text-[#0A192F]' : 'text-slate-200 hover:text-white'
              }`}
            >
              المحادثة وتقسيم الكتب
            </button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="p-2 rounded-lg border border-white/20 hover:bg-white/10"
            title="بدء نص جديد"
          >
            <RotateCcw className="w-4 h-4 text-[#D4AF37]" />
          </button>
          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/10"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODE 1: AUTO ASSISTANT PIPELINE (INPUT -> CONFIRM -> AUTO INFOG.) */}
      {/* ================================================================= */}
      {viewMode === 'paste_only' ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Hidden Inputs for Image/Camera & PDF/Word Text Capture */}
          <input
            ref={pasteImageInputRef}
            type="file"
            accept="image/*"
            onChange={handleGrabImageText}
            className="hidden"
          />
          <input
            ref={pasteFileInputRef}
            type="file"
            accept="application/pdf,.pdf,.docx,.pptx,.txt,.md"
            onChange={handleGrabDocumentText}
            className="hidden"
          />

          {/* Stepper Indicator */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { id: 'input', num: '1', label: 'إضافة النص أو الملف' },
              { id: 'classified', num: '2', label: 'تأكيد المرحلة والملخص' },
              { id: 'completed', num: '3', label: 'الملخص وصور الانفوجرافيك' },
            ].map((st) => {
              const active = pasteStep === st.id;
              const passed =
                (pasteStep === 'classified' && st.id === 'input') ||
                (pasteStep === 'completed' && (st.id === 'input' || st.id === 'classified'));
              return (
                <div
                  key={st.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-bold transition-colors ${
                    active
                      ? 'border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#D4AF37]'
                      : passed
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : passed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {passed ? <Check className="w-3 h-3" /> : st.num}
                  </span>
                  <span className="truncate">{st.label}</span>
                </div>
              );
            })}
          </div>

          {/* Step 1 Card: Input (shown cleanly in input & classified steps) */}
          {pasteStep !== 'completed' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  الصق النص الكتابي أو ارفع الملف (PDF / Word / صورة)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={extractingFile || analyzing || saving}
                    onClick={() => void handleGrabClipboard()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-xs font-bold hover:opacity-95 disabled:opacity-50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>لصق من الحافظة</span>
                  </button>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing || saving}
                    onClick={() => pasteFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#D4AF37] px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>استيراد ملف PDF / Word</span>
                  </button>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing || saving}
                    onClick={() => pasteImageInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>قراءة من صورة</span>
                  </button>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing || saving}
                    onClick={handleToggleVoiceGrab}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      listeningVoice
                        ? 'border-red-500 bg-red-600 text-white animate-pulse'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {listeningVoice ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#C89B3C]" />}
                    <span>{listeningVoice ? 'إيقاف الصوت' : 'إملاء صوتي'}</span>
                  </button>
                </div>
              </div>

              {lastFileMeta.fileName && (
                <div className="inline-flex items-center gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-[#C89B3C]/40 px-3 py-1 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>تم استخراج النص من: {lastFileMeta.fileName}</span>
                </div>
              )}

              <textarea
                rows={pasteStep === 'classified' ? 4 : 8}
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  if (pasteStep === 'classified') setPasteStep('input');
                }}
                placeholder="الصق هنا أي نص درس أو ملخص أو مراجعة نهائية أو أسئلة — اضغط تحليل بالأسفل وسيحدد المساعد المرحلة والصف ونوع الملخص تلقائياً ثم يعرضه عليك للتأكيد وتنفيذ الانفوجرافيك والنشر..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500 tabular-nums">
                  {extractingFile
                    ? 'جاري قراءة واستخراج النص من الملف...'
                    : pasteText.trim()
                    ? `${countWords(pasteText)} كلمة جاهزة للتحليل التلقائي`
                    : 'في انتظار إضافة النص أو رفع الملف...'}
                </span>

                <button
                  type="button"
                  disabled={analyzing || extractingFile || saving || pasteText.trim().length < 15}
                  onClick={() => void handleAnalyzePasteText()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-white px-5 py-2.5 text-xs sm:text-sm font-bold disabled:opacity-50 shadow-sm"
                >
                  {analyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  ) : (
                    <Wand2 className="w-4 h-4 text-[#D4AF37]" />
                  )}
                  <span>
                    {analyzing
                      ? 'جاري تحليل النص وتحديد المرحلة والملخص...'
                      : 'تحليل تلقائي وتحديد المرحلة والملخص ✨'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Detection Confirmation Card + Pipeline Options */}
          {pasteStep === 'classified' && lessons.length > 0 && (
            <div className="space-y-4">
              {/* Clarification Prompt if confidence is low */}
              {classification.needsClarification && !clarificationResolved && (
                <div className="rounded-2xl border-2 border-[#C89B3C] bg-amber-50/75 dark:bg-amber-950/20 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <HelpCircle className="w-6 h-6 text-[#C89B3C] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white">
                        {classification.clarificationQuestion ||
                          'النص ده تبع أي مرحلة وصف دراسي بالضبط؟ اختر للتأكيد:'}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {classification.reasoning}
                      </p>
                    </div>
                  </div>

                  {classification.candidateChoices && classification.candidateChoices.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        الاختيارات المرشحة للنص (اضغط اختيار لتأكيده):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {classification.candidateChoices.map((cand, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => applyCandidateChoice(cand)}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C] hover:bg-amber-50/50 dark:hover:bg-amber-950/30 p-3 text-right text-xs font-bold transition-colors"
                          >
                            <span>{cand.label}</span>
                            <Check className="w-4 h-4 text-[#C89B3C] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Primary Confirmation Summary Banner */}
              <div className="rounded-2xl border-2 border-emerald-400/80 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        تأكيد التصنيف التلقائي — هل هذه البيانات صحيحة؟
                      </p>
                      <h4 className="text-sm sm:text-base font-display font-extrabold text-slate-900 dark:text-white">
                        النص ده تبع: {classification.stage} ← {classification.grade} · {classification.subject}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-0.5 font-bold">
                          نوع المحتوى: {classification.contentType}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 font-semibold text-slate-700 dark:text-slate-200">
                          {classification.summaryKindLabel || 'ملخص انفوجرافيك بالصور'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 font-semibold text-slate-700 dark:text-slate-200">
                          النظام: {classification.system}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowManualTrackOverride((v) => !v)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]"
                  >
                    {showManualTrackOverride ? 'إخفاء التعديل' : 'تعديل المرحلة / الصف / النوع'}
                  </button>
                </div>

                {/* Quick 1-tap Summary Type + Unit/Lesson Editor */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      عنوان الملخص / الدرس
                    </label>
                    <input
                      type="text"
                      value={primaryLessonDraft?.title || ''}
                      onChange={(e) =>
                        setLessons((prev) =>
                          prev.map((l, idx) => (idx === 0 ? { ...l, title: e.target.value } : l))
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      الوحدة / الباب
                    </label>
                    <input
                      type="text"
                      value={primaryLessonDraft?.unit || ''}
                      onChange={(e) =>
                        setLessons((prev) =>
                          prev.map((l, idx) => (idx === 0 ? { ...l, unit: e.target.value } : l))
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      الدرس التابع له
                    </label>
                    <input
                      type="text"
                      value={primaryLessonDraft?.lesson || ''}
                      onChange={(e) =>
                        setLessons((prev) =>
                          prev.map((l, idx) => (idx === 0 ? { ...l, lesson: e.target.value } : l))
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Quick Summary Type Pills + Diploma Department if Diploma */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 ml-1">
                      تبع أي ملخص:
                    </span>
                    {QUICK_SUMMARY_TYPES.map((t) => {
                      const active = classification.contentType === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setClassification((prev) => {
                              const next = { ...prev, contentType: t };
                              syncPosterDefaultsFromClassification(next, lessons.length);
                              return next;
                            });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                            active
                              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>

                  {isDiplomaSelected && diplomaDepartments.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
                      <label className="font-bold text-slate-700 dark:text-slate-200">قسم الدبلومة:</label>
                      <select
                        value={diplomaDepartmentId}
                        onChange={(e) => setDiplomaDepartmentId(e.target.value)}
                        className="rounded-lg border border-purple-300 dark:border-purple-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold"
                      >
                        {diplomaDepartments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Expandable 1-Tap Manual Stage/Grade/Subject Override */}
                {(showManualTrackOverride || (classification.needsClarification && !clarificationResolved)) && (
                  <div className="pt-3 border-t border-emerald-200 dark:border-emerald-900/40 space-y-3">
                    <div>
                      <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        تحديد المادة:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {subjectOptions.map((subj) => (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => {
                              setClassification((prev) => {
                                const isDipSubj = subj === 'التربوي';
                                const nextStage = isDipSubj
                                  ? 'الدبلومة التربوية (التربوي)'
                                  : prev.stage;
                                const nextGrade = isDipSubj
                                  ? GRADES_BY_STAGE['الدبلومة التربوية (التربوي)'][0]
                                  : prev.grade;
                                const next: CurriculumIngestionClassification = {
                                  ...prev,
                                  subject: subj,
                                  stage: nextStage,
                                  grade: nextGrade,
                                  system: defaultSystemForStage(nextStage),
                                };
                                syncPosterDefaultsFromClassification(next, lessons.length);
                                return next;
                              });
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                              classification.subject === subj
                                ? 'bg-[#0A192F] text-white border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {subj}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        تحديد المرحلة والصف الدراسي:
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {STAGES.flatMap((st) =>
                          (GRADES_BY_STAGE[st] || []).map((g) => (
                            <button
                              key={`ov_${st}_${g}`}
                              type="button"
                              onClick={() => {
                                setClassification((prev) => {
                                  const next: CurriculumIngestionClassification = {
                                    ...prev,
                                    stage: st,
                                    grade: g,
                                    system: defaultSystemForStage(st),
                                    subject:
                                      st === 'الدبلومة التربوية (التربوي)' &&
                                      subjectOptions.includes('التربوي')
                                        ? 'التربوي'
                                        : prev.subject,
                                    folder:
                                      st === 'الدبلومة التربوية (التربوي)'
                                        ? 'مذكرات وكتب التربوي'
                                        : prev.folder,
                                  };
                                  syncPosterDefaultsFromClassification(next, lessons.length);
                                  return next;
                                });
                                setClarificationResolved(true);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                                classification.grade === g
                                  ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                              }`}
                            >
                              {g}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Preview of Extracted AI Summary */}
                {primaryLessonDraft?.summary && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-white/90 dark:bg-[#0D1B30] p-3.5 space-y-2">
                    <p className="text-xs font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>معاينة التلخيص المستخرج (سيُضاف تلقائياً مع الصور):</span>
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {primaryLessonDraft.summary}
                    </p>
                    {primaryLessonDraft.keyConcepts && primaryLessonDraft.keyConcepts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {primaryLessonDraft.keyConcepts.map((kc, kIdx) => (
                          <span
                            key={kIdx}
                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            {kc}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Automated Pipeline Execution Switches */}
              <div className="rounded-2xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-[#11223D] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-xs sm:text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#C89B3C]" />
                    <span>الإجراءات التلقائية بمجرد تأكيدك:</span>
                  </h5>
                  <span className="text-[11px] text-slate-500">يمكنك تعديل القالب أو اللون قبل التنفيذ</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <label className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSaveToLibrary}
                      onChange={(e) => setAutoSaveToLibrary(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="block text-slate-900 dark:text-white">
                        حفظ الملخص والنص في المرحلة
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        يُحفظ في المكتبة {isDiplomaSelected ? '+ ركن الدبلومة التربوية' : '+ بوابة الطلاب'}
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2 rounded-xl border border-[#C89B3C] bg-white dark:bg-slate-900/70 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoGenerateInfographic}
                      onChange={(e) => setAutoGenerateInfographic(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="block text-slate-900 dark:text-white">
                        تحويل لصور انفوجرافيك ونشرها
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        تصميم تلقائي مطابق لقوالب المنصة ونشر للطلاب
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoExtractQuestions}
                      onChange={(e) => setAutoExtractQuestions(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="block text-slate-900 dark:text-white">
                        استخراج أسئلة لبنك الأسئلة
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        تجهيز أسئلة تدريبية في البنك لاستخدامها لاحقاً
                      </span>
                    </span>
                  </label>
                </div>

                {autoGenerateInfographic && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        نمط صور الانفوجرافيك
                      </label>
                      <select
                        value={selectedPosterMode}
                        onChange={(e) => setSelectedPosterMode(e.target.value as PosterMode)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                      >
                        {POSTER_MODE_QUICK_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        ألوان التصميم
                      </label>
                      <select
                        value={selectedPosterTheme}
                        onChange={(e) => setSelectedPosterTheme(e.target.value as PosterThemeId)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                      >
                        {POSTER_THEMES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sharedWithStudents}
                          onChange={(e) => setSharedWithStudents(e.target.checked)}
                        />
                        <span>نشر وإتاحة فورية للطلاب بالمرحلة</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm & Auto-Execute Action Bar */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {saving && pipelinePhaseText ? (
                    <span className="inline-flex items-center gap-2 text-[#0A192F] dark:text-[#D4AF37] font-bold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{pipelinePhaseText}</span>
                    </span>
                  ) : (
                    <span>بمجرد الضغط على التأكيد سيتم الحفظ والتلخيص وتصميم الصور تلقائياً</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleExecuteAutoPipeline({ andCreateExam: false })}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#0A192F] to-[#163C7A] border border-[#C89B3C] text-white px-5 py-2.5 text-xs sm:text-sm font-bold disabled:opacity-50 shadow-md hover:opacity-95"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
                    )}
                    <span>
                      {saving
                        ? 'جاري التنفيذ التلقائي...'
                        : 'أيوة، أكّد المرحلة ونفّذ التلخيص والانفوجرافيك تلقائياً'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setThreeLevelModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0A192F] dark:border-[#D4AF37] text-[#0A192F] dark:text-[#FDE68A] px-3.5 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    <Layers className="w-4 h-4 text-[#C89B3C]" />
                    <span>توليد 3 مستويات امتحانات</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleExecuteAutoPipeline({ andCreateExam: true })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#b58a30] text-[#0A192F] px-4 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>حفظ وإنشاء امتحان تفاعلي</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Completed Result + Live Infographic Poster Preview Gallery */}
          {pasteStep === 'completed' && (
            <div className="space-y-5">
              {/* Success Summary Banner */}
              <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/20 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-base font-display font-extrabold text-slate-900 dark:text-white">
                        تم التنفيذ التلقائي الكامل بنجاح!
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        المسار المؤكد: <strong>{classification.stage}</strong> ←{' '}
                        <strong>{classification.grade}</strong> · <strong>{classification.subject}</strong> (
                        {classification.contentType})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>إضافة نص أو ملف جديد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setThreeLevelModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-3.5 py-2 text-xs font-bold"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>توليد 3 مستويات امتحانات</span>
                    </button>
                    {savedLibraryResult.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSavedAndCreateExam(savedLibraryResult)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>إنشاء امتحان من هذا الملخص</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Checklist of what succeeded */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                  {savedLibraryResult.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-emerald-200 dark:border-emerald-800 px-3 py-2 flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        حفظ الملخص ({savedLibraryResult.length}) في المكتبة
                        {savedDiplomaSource ? ' + الدبلومة التربوية' : ''}
                      </span>
                    </div>
                  )}
                  {generatedBlueprint && (
                    <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-emerald-200 dark:border-emerald-800 px-3 py-2 flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        تصميم {generatedBlueprint.pages.length} بوستر انفوجرافيك{' '}
                        {publishedPosterDeck ? 'ونشره للطلاب' : ''}
                        {generatedBlueprint.auditReport
                          ? ` · تغطية ${generatedBlueprint.auditReport.distributionRatioPct}%`
                          : ''}
                      </span>
                    </div>
                  )}
                  {extractedBankCount > 0 && (
                    <div className="rounded-xl bg-white dark:bg-[#0D1B30] border border-emerald-200 dark:border-emerald-800 px-3 py-2 flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>إضافة {extractedBankCount} أسئلة إلى بنك الأسئلة</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Live Generated Infographic Preview + Export Bar */}
              {generatedBlueprint && currentPreviewPage && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#081222] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Layers className="w-4 h-4 text-[#C89B3C]" />
                      <h5 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                        معاينة صور الانفوجرافيك الجاهزة ({activePreviewPageIndex + 1} /{' '}
                        {generatedBlueprint.pages.length})
                      </h5>
                      {generatedBlueprint.auditReport && (
                        <span className="rounded-full bg-[#0A192F] text-[#FDE68A] px-2.5 py-0.5 text-[11px] font-bold tabular-nums">
                          تغطية المحتوى: {generatedBlueprint.auditReport.distributionRatioPct}%
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {generatedBlueprint.pages.length > 1 && (
                        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
                          <button
                            type="button"
                            disabled={activePreviewPageIndex === 0}
                            onClick={() => setActivePreviewPageIndex((p) => Math.max(0, p - 1))}
                            className="p-1.5 rounded-lg disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <div className="flex items-center gap-1 overflow-x-auto max-w-[260px] px-1">
                            {generatedBlueprint.pages.map((pg, idx) => (
                              <button
                                key={pg.id}
                                type="button"
                                onClick={() => setActivePreviewPageIndex(idx)}
                                className={`px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap tabular-nums ${
                                  idx === activePreviewPageIndex
                                    ? 'bg-[#0A192F] text-[#FDE68A]'
                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                ص {pg.pageNumber}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            disabled={activePreviewPageIndex >= generatedBlueprint.pages.length - 1}
                            onClick={() =>
                              setActivePreviewPageIndex((p) =>
                                Math.min(generatedBlueprint.pages.length - 1, p + 1)
                              )
                            }
                            className="p-1.5 rounded-lg disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={exportingPng}
                        onClick={() => void handleExportPreviewPng()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        {exportingPng ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                        )}
                        <span>تنزيل PNG</span>
                      </button>

                      {generatedBlueprint.pages.length > 1 && (
                        <button
                          type="button"
                          disabled={exportingZip}
                          onClick={() => void handleExportAllPreviewZip()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <FileArchive className="w-3.5 h-3.5 text-[#C89B3C]" />
                          <span>تنزيل الكل ZIP</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                        <span>طباعة</span>
                      </button>

                      {onOpenPosterInStudio && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenPosterInStudio({
                              title: generatedBlueprint.title,
                              rawText: pasteText,
                              mode: selectedPosterMode,
                              subject: classification.subject,
                              grade: isDiplomaSelected ? 'الدبلومة التربوية' : classification.grade,
                              stage: classification.stage,
                              audience: isDiplomaSelected ? 'diploma' : 'school',
                              departmentId: isDiplomaSelected ? diplomaDepartmentId : undefined,
                              designTemplateId: generatedBlueprint.catalogTemplateId,
                              fidelityMode: generatedBlueprint.fidelityMode,
                              pageSize: generatedBlueprint.pageSize,
                              includeIllustrations: generatedBlueprint.includeIllustrations,
                              blueprint: generatedBlueprint,
                              publishedDeckId: publishedPosterDeck?.id,
                            });
                            if (variant === 'modal' && onClose) onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>تعديل في استوديو البوسترات</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Responsive Live Scaled Poster Canvas */}
                  <div className="overflow-x-auto flex justify-center py-2">
                    <div className="origin-top scale-[0.52] sm:scale-[0.74] md:scale-[0.86] -mb-[440px] sm:-mb-[230px] md:-mb-[120px] shadow-2xl rounded-xl">
                      <PosterRenderer
                        blueprint={generatedBlueprint}
                        page={currentPreviewPage}
                        showAnswersInline
                        showQrCode
                        totalPagesCount={generatedBlueprint.pages.length}
                      />
                    </div>
                  </div>

                  {/* Off-screen full-scale export containers for crisp PNG/ZIP capture */}
                  <div
                    aria-hidden="true"
                    style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none', opacity: 0 }}
                  >
                    {generatedBlueprint.pages.map((p) => (
                      <div key={p.id}>
                        <PosterRenderer
                          blueprint={generatedBlueprint}
                          page={p}
                          showAnswersInline
                          showQrCode
                          totalPagesCount={generatedBlueprint.pages.length}
                          forwardRef={(el) => {
                            posterPreviewRefs.current[p.id] = el;
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ================================================================= */
        /* MODE 2: CHAT + ATOMIC MULTI-LESSON BOOK SPLITTER                  */
        /* ================================================================= */
        <>
          <div className="lg:hidden flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#091426] shrink-0">
            <button
              type="button"
              onClick={() => setMobilePane('chat')}
              className={`flex-1 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                mobilePane === 'chat'
                  ? 'border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] bg-white dark:bg-[#0D1B30]'
                  : 'border-transparent text-slate-500'
              }`}
            >
              المحادثة وإدخال النصوص والملفات
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('atoms')}
              className={`flex-1 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                mobilePane === 'atoms'
                  ? 'border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] bg-white dark:bg-[#0D1B30]'
                  : 'border-transparent text-slate-500'
              }`}
            >
              المسار والذرات الجاهزة ({lessons.length})
            </button>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* Chat Pane */}
            <div
              className={`${
                mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
              } lg:col-span-6 flex-col min-h-0 border-l border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#081222] max-h-[540px] lg:max-h-[600px]`}
            >
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        m.role === 'user'
                          ? 'bg-[#C89B3C] text-[#0A192F]'
                          : 'bg-[#0A192F] text-[#D4AF37] border border-[#C89B3C]/40'
                      }`}
                    >
                      {m.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                    </div>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed space-y-2 ${
                        m.role === 'user'
                          ? 'bg-[#0A192F] text-white rounded-tl-sm'
                          : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tr-sm shadow-sm'
                      }`}
                    >
                      {m.fileName && (
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold">
                          <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>{m.fileName}</span>
                          {m.wordCount ? <span className="opacity-75">({m.wordCount} كلمة)</span> : null}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{m.text}</p>
                      {m.suggestions && m.suggestions.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {m.suggestions.map((sug, idx) => (
                            <button
                              key={idx}
                              type="button"
                              disabled={analyzing || extractingFile}
                              onClick={() => {
                                if (sug.includes('حفظ وتوليد')) {
                                  void handleExecuteAutoPipeline({ andCreateExam: true });
                                } else {
                                  void handleSend(sug);
                                }
                              }}
                              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 transition-colors"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {(analyzing || extractingFile) && (
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {extractingFile
                        ? 'جاري قراءة الملف واستخراج النصوص منه...'
                        : 'جاري قراءة النص وتحديد المرحلة والملخص وتكوين الذرات...'}
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] space-y-2.5 shrink-0">
                {pendingAttachment && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-[#C89B3C]/50 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#C89B3C] shrink-0" />
                      <span className="font-bold truncate">{pendingAttachment.fileName}</span>
                      <span className="text-slate-500 shrink-0 tabular-nums">
                        ({countWords(pendingAttachment.extractedText)} كلمة)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingAttachment(null)}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={extractingFile || analyzing}
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] text-slate-700 dark:text-slate-200 shrink-0 min-h-[44px]"
                    title="رفع كتاب PDF أو Word أو صورة"
                  >
                    <Paperclip className="w-4 h-4 text-[#C89B3C]" />
                  </button>
                  <textarea
                    rows={3}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder="الصق نص الكتاب أو الدرس هنا، أو اكتب تعليماتك..."
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#C89B3C]/40"
                  />
                  <button
                    type="button"
                    disabled={analyzing || extractingFile || (!composerText.trim() && !pendingAttachment)}
                    onClick={() => void handleSend()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-white px-4 py-2.5 text-xs sm:text-sm font-bold min-h-[44px] shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4 text-[#D4AF37]" />
                    <span className="hidden sm:inline">تحليل</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Classification & Atomic Lesson Inspector Pane */}
            <div
              className={`${
                mobilePane === 'atoms' ? 'flex' : 'hidden lg:flex'
              } lg:col-span-6 flex-col min-h-0 bg-white dark:bg-[#0D1B30] max-h-[540px] lg:max-h-[600px]`}
            >
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="rounded-2xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-[#C89B3C]" />
                      <h4 className="text-xs sm:text-sm font-display font-bold text-slate-900 dark:text-white">
                        المسار الدراسي المكتشف تلقائياً
                      </h4>
                    </div>
                    {lessons.length > 0 && (
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>جاهز للتأكيد والحفظ</span>
                      </span>
                    )}
                  </div>

                  {classification.candidateChoices &&
                    classification.candidateChoices.length > 0 &&
                    classification.needsClarification && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                          {classification.clarificationQuestion || 'اختر المسار الصحيح:'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {classification.candidateChoices.map((cand, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => applyCandidateChoice(cand)}
                              className="px-2.5 py-1 rounded-lg border border-[#C89B3C] bg-white dark:bg-slate-900 text-[11px] font-bold hover:bg-amber-50"
                            >
                              {cand.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">المرحلة</label>
                      <select
                        value={classification.stage}
                        onChange={(e) => {
                          const st = e.target.value as StageType;
                          const firstGrade = (GRADES_BY_STAGE[st] || ALL_GRADES)[0];
                          setClassification((prev) => {
                            const next = {
                              ...prev,
                              stage: st,
                              grade: firstGrade,
                              system: st === 'الدبلومة التربوية (التربوي)' ? 'الدبلومة التربوية' : prev.system,
                              subject: st === 'الدبلومة التربوية (التربوي)' ? 'التربوي' : prev.subject,
                            };
                            syncPosterDefaultsFromClassification(next, lessons.length);
                            return next;
                          });
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        {STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">الصف / المسار</label>
                      <select
                        value={classification.grade}
                        onChange={(e) => setClassification((prev) => ({ ...prev, grade: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        {(GRADES_BY_STAGE[classification.stage as StageType] || ALL_GRADES).map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">النظام</label>
                      <select
                        value={classification.system}
                        onChange={(e) => setClassification((prev) => ({ ...prev, system: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        {SYSTEMS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">المادة</label>
                      <select
                        value={classification.subject}
                        onChange={(e) => setClassification((prev) => ({ ...prev, subject: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        {subjectOptions.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">نوع المحتوى</label>
                      <select
                        value={classification.contentType}
                        onChange={(e) => setClassification((prev) => ({ ...prev, contentType: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        {LIBRARY_CONTENT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">المجلد</label>
                      <select
                        value={classification.folder}
                        onChange={(e) => setClassification((prev) => ({ ...prev, folder: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        {Array.from(new Set([...folderOptions, classification.folder]))
                          .filter(Boolean)
                          .map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={sharedWithStudents}
                        onChange={(e) => setSharedWithStudents(e.target.checked)}
                      />
                      <span>إتاحة هذه الدروس والملخصات للطلاب</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-[#0A192F] dark:text-[#D4AF37]">
                      <input
                        type="checkbox"
                        checked={autoGenerateInfographic}
                        onChange={(e) => setAutoGenerateInfographic(e.target.checked)}
                      />
                      <span>توليد ونشر صور انفوجرافيك تلقائياً</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Atom className="w-4 h-4 text-[#C89B3C]" />
                      <h4 className="text-xs sm:text-sm font-display font-bold">
                        الذرات التعليمية المستخرجة ({selectedLessonsCount} / {lessons.length})
                      </h4>
                    </div>
                    {totalWords > 0 && (
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        إجمالي المحتوى: {totalWords.toLocaleString()} كلمة
                      </span>
                    )}
                  </div>

                  {lessons.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
                      <BookOpen className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-700" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        بانتظار نصك أو كتابك في المحادثة
                      </p>
                    </div>
                  ) : (
                    lessons.map((atom, idx) => {
                      const isExpanded = expandedLessonId === atom.id;
                      const isChecked = atom.selected !== false;
                      return (
                        <div
                          key={atom.id}
                          className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                            isChecked
                              ? 'border-[#C89B3C]/60 bg-white dark:bg-[#11223D]'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 opacity-65'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setLessons((prev) =>
                                    prev.map((x) => (x.id === atom.id ? { ...x, selected: e.target.checked } : x))
                                  )
                                }
                              />
                              <span className="w-6 h-6 rounded-lg bg-[#0A192F] text-[#D4AF37] text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                                {idx + 1}
                              </span>
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {atom.lesson || atom.title}
                              </span>
                            </label>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {countWords(atom.extractedText)} كلمة
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpandedLessonId(isExpanded ? null : atom.id)}
                                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setLessons((prev) => prev.filter((x) => x.id !== atom.id))}
                                className="p-1 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                            <input
                              type="text"
                              value={atom.title}
                              onChange={(e) =>
                                setLessons((prev) =>
                                  prev.map((x) => (x.id === atom.id ? { ...x, title: e.target.value } : x))
                                )
                              }
                              placeholder="عنوان المصدر"
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
                            />
                            <input
                              type="text"
                              value={atom.unit}
                              onChange={(e) =>
                                setLessons((prev) =>
                                  prev.map((x) => (x.id === atom.id ? { ...x, unit: e.target.value } : x))
                                )
                              }
                              placeholder="الوحدة"
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5"
                            />
                            <input
                              type="text"
                              value={atom.lesson}
                              onChange={(e) =>
                                setLessons((prev) =>
                                  prev.map((x) => (x.id === atom.id ? { ...x, lesson: e.target.value } : x))
                                )
                              }
                              placeholder="الدرس"
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-bold text-[#0A192F] dark:text-[#D4AF37]"
                            />
                          </div>

                          {isExpanded && (
                            <textarea
                              rows={6}
                              value={atom.extractedText}
                              onChange={(e) =>
                                setLessons((prev) =>
                                  prev.map((x) => (x.id === atom.id ? { ...x, extractedText: e.target.value } : x))
                                )
                              }
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs leading-relaxed"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#091426] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-slate-500">
                  {saving && pipelinePhaseText ? (
                    <span className="font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{pipelinePhaseText}</span>
                    </span>
                  ) : selectedLessonsCount > 0 ? (
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        جاهز لحفظ {selectedLessonsCount} {selectedLessonsCount === 1 ? 'ذرة' : 'ذرات'}
                        {autoGenerateInfographic ? ' + صور انفوجرافيك' : ''}
                      </span>
                    </span>
                  ) : (
                    <span>أرسل نصاً أو ملفاً للبدء</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || selectedLessonsCount === 0}
                    onClick={() => void handleExecuteAutoPipeline({ andCreateExam: false })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-white px-4 py-2 text-xs font-bold min-h-[40px] disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>
                      {saving
                        ? 'جاري التنفيذ...'
                        : autoGenerateInfographic
                        ? 'أكّد واحفظ + انشر الانفوجرافيك'
                        : 'حفظ في المكتبة'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={saving || selectedLessonsCount === 0}
                    onClick={() => void handleExecuteAutoPipeline({ andCreateExam: true })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#b58a30] text-[#0A192F] px-4 py-2 text-xs font-bold min-h-[40px] disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>حفظ وإنشاء امتحان فوراً</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <ThreeLevelExamGeneratorModal
        open={threeLevelModalOpen}
        onClose={() => setThreeLevelModalOpen(false)}
        titlePrefix={
          lessons.find((l) => l.selected !== false)?.lesson ||
          lessons.find((l) => l.selected !== false)?.title ||
          classification.subject
        }
        stage={classification.stage}
        grade={classification.grade}
        system={classification.system}
        subject={classification.subject}
        unit={lessons.find((l) => l.selected !== false)?.unit || ''}
        lesson={lessons.find((l) => l.selected !== false)?.lesson || ''}
        sourceText={
          lessons
            .filter((l) => l.selected !== false)
            .map((l) => [l.summary, l.extractedText].filter(Boolean).join('\n'))
            .join('\n\n')
            .trim() || pasteText.trim()
        }
        targetGroupIds={sharedWithStudents ? targetGroupIds : []}
        departmentId={diplomaDepartmentId}
        courseId={diplomaCourses.find((c) => c.name === classification.subject)?.id}
        questionCountPerLevel={6}
        onPublished={onSaved}
        notify={notify}
      />
    </div>
  );
};

export const SmartLibraryIngestionModal: React.FC<SmartLibraryIngestionModalProps> = ({
  open,
  onClose,
  ...rest
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto">
      <SmartContentAutoAssistant {...rest} variant="modal" onClose={onClose} />
    </div>
  );
};
