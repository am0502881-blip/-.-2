import React, { useEffect, useRef, useState } from 'react';
import {
  Atom,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FileText,
  FolderOpen,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError } from '../lib/clipboard';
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
  type Group,
  type LibraryItem,
  type StageType,
} from '../types';
import {
  ingestCurriculumWithAi,
  makeId,
  normalizeArabicCompare,
  saveMultipleLibraryItems,
} from '../services/platformService';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  fileName?: string;
  wordCount?: number;
  suggestions?: string[];
  createdAt: string;
}

interface SmartLibraryIngestionModalProps {
  open: boolean;
  initialMode?: 'paste_only' | 'chat_atoms';
  onClose: () => void;
  groups: Group[];
  subjects?: string[];
  folders?: string[];
  onSaved: () => Promise<void>;
  onSavedAndCreateExam: (items: LibraryItem[]) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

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

  // Subject heuristics
  const isDiploma =
    /(تربوي|تربيه|اصول التربيه|علم نفس|منهج|طرق تدريس|تقويم تربوي|فلسفه التربيه|تاريخ التربيه|دبلوم)/.test(
      norm
    );
  const isHistory =
    /(ثانوي|حمله فرنسيه|محمد علي|ثوره 1919|عرابي|سعد زغلول|سنه 1798|1805|1952|الخديوي|السلطان|الدوله العثمانيه|فرعون|بطالمه)/.test(
      norm
    );
  const isSocialStudies =
    /(خريطه|مناخ|تضاريس|خطوط الطول|دوائر العرض|مصر|الوطن العربي|هضب|نهر النيل|البحر المتوسط|البحر الاحمر|قناه السويس|سكان|محافظ)/.test(
      norm
    );
  const isArabic =
    /(مبتدا|خبر|فاعل|مفعول|اعراب|نحو|بلاغه|تشبيه|استعاره|كنايه|همزه|كان واخواتها|ان واخواتها|جمع مذكر|نعت|حال|تمييز|بناء الفعل|قصيده|شعر|نصوص)/.test(
      norm
    );

  // Grade heuristics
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
    (firstLine && firstLine.length <= 60 ? firstLine : `درس ${detectedSubject}`);

  return {
    assistantReply: needsClarification
      ? `قرأت النص (${countWords(rawText)} كلمة) وتوقعت أنه في مادة "${detectedSubject}"، لكنني غير متأكد من الصف الدراسي بدقة — اختر الصف المناسب من الاختيارات:`
      : `تم التعرف تلقائياً على النص: ${finalGrade} · ${detectedSubject}.`,
    classification: {
      stage: finalStage,
      grade: finalGrade,
      system: detectedSystem,
      subject: detectedSubject,
      contentType: 'شرح',
      folder:
        finalStage === 'الدبلومة التربوية (التربوي)'
          ? 'مذكرات وكتب التربوي'
          : 'المناهج الأساسية',
      reasoning: needsClarification
        ? 'النص لا يذكر اسم الصف الدراسي صراحةً — يرجى تأكيد الصف والمادة باختيار واحد من القائمة.'
        : 'تم تحديد المرحلة والصف والمادة تلقائياً من محتوى النص.',
      confidence: needsClarification ? 'low' : 'high',
      needsClarification,
      clarificationQuestion: needsClarification
        ? 'النص ده تبع أي صف دراسي ومادة بالضبط؟ اختر من الاختيارات التالية:'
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
        summary: `نص تعليمي محفوظ (${countWords(rawText)} كلمة) للاعتماد عليه في بناء الامتحانات.`,
        keyConcepts: [],
        extractedText: rawText.trim(),
        suggestedQuestionPrompts: [],
        selected: true,
      },
    ],
    followUpSuggestions: ['حفظ وتوليد امتحان مباشر'],
  };
}

export const SmartLibraryIngestionModal: React.FC<SmartLibraryIngestionModalProps> = ({
  open,
  initialMode = 'paste_only',
  onClose,
  groups,
  subjects,
  folders = [],
  onSaved,
  onSavedAndCreateExam,
  notify,
}) => {
  const subjectOptions = subjects && subjects.length > 0 ? subjects : SUBJECTS;
  const folderOptions = Array.from(
    new Set(['المناهج الأساسية', 'كتب ومذكرات', 'مذكرات وكتب التربوي', ...folders])
  );

  const [viewMode, setViewMode] = useState<'paste_only' | 'chat_atoms'>(initialMode);
  const [mobilePane, setMobilePane] = useState<'chat' | 'atoms'>('chat');

  // Paste-Only Minimal Mode State
  const [pasteText, setPasteText] = useState('');
  const [pasteStep, setPasteStep] = useState<'input' | 'classified'>('input');
  const [showManualTrackOverride, setShowManualTrackOverride] = useState(false);
  const [clarificationResolved, setClarificationResolved] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const voiceRecRef = useRef<{ stop: () => void } | null>(null);
  const pasteImageInputRef = useRef<HTMLInputElement | null>(null);
  const pasteFileInputRef = useRef<HTMLInputElement | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_msg',
      role: 'assistant',
      text:
        'أهلاً بك يا أستاذ! أنا مساعدك الذكي المتخصص في قراءة الكتب والملفات والنصوص.\n' +
        'أرسل لي أي نص تعليمي أو ارفع كتاب PDF / Word / صورة، وسأقوم بقراءته وتحديد المرحلة والصف والمادة تلقائياً أو سؤالك باختيارات واضحة وتجهيزه لصناعة الامتحانات فوراً.',
      suggestions: [
        'الصق نصاً واكتب: هذا النص تبع الدرس الأول',
        'قسّم المحتوى المرفوع إلى دروس ذرية منفصلة',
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

  const [classification, setClassification] = useState<CurriculumIngestionClassification>({
    stage: 'المرحلة الإعدادية',
    grade: GRADES_BY_STAGE['المرحلة الإعدادية'][0],
    system: 'التربية والتعليم',
    subject: subjectOptions[0] || 'اللغة العربية',
    contentType: 'شرح',
    folder: 'المناهج الأساسية',
    reasoning: '',
  });
  const [lessons, setLessons] = useState<CurriculumIngestionLessonDraft[]>([]);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [sharedWithStudents, setSharedWithStudents] = useState(false);
  const [targetGroupIds, setTargetGroupIds] = useState<string[]>([]);
  const [lastFileMeta, setLastFileMeta] = useState<{ fileName: string; fileMime: string }>({
    fileName: '',
    fileMime: '',
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setViewMode(initialMode);
    }
  }, [open, initialMode]);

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

  if (!open) return null;

  const handleReset = () => {
    setPasteText('');
    setPasteStep('input');
    setShowManualTrackOverride(false);
    setClarificationResolved(false);
    setMessages([
      {
        id: makeId('msg'),
        role: 'assistant',
        text: 'تم بدء جلسة جديدة! أرسل نصاً كتابياً أو ارفع ملف كتاب/مذكرة لتحليله وتصنيفه وتوزيعه كذرات دروس.',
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
    setSharedWithStudents(false);
    setTargetGroupIds([]);
    setLastFileMeta({ fileName: '', fileMime: '' });
    setClassification({
      stage: 'المرحلة الإعدادية',
      grade: GRADES_BY_STAGE['المرحلة الإعدادية'][0],
      system: 'التربية والتعليم',
      subject: subjectOptions[0] || 'اللغة العربية',
      contentType: 'شرح',
      folder: 'المناهج الأساسية',
      reasoning: '',
    });
  };

  // ---------- Paste-Only Grab Text Helpers ----------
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
            const data = (await resp.json()) as { extractedText?: string };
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
      const data = (await resp.json()) as { extractedText?: string; warning?: string; error?: string };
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
      notify('success', `تم إمساك النص من "${file.name}" (${countWords(grabbed)} كلمة).`);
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
      notify('error', 'الصق نصاً كتابياً (15 حرفاً على الأقل) ليتم تحليله وتحديد صفه.');
      return;
    }
    setAnalyzing(true);
    setClarificationResolved(false);
    setShowManualTrackOverride(false);
    try {
      let result: CurriculumIngestionResult;
      try {
        result = await ingestCurriculumWithAi({
          rawText: clean,
          instruction:
            'اقرأ هذا النص فقط. إذا كان الصف والمادة واضحين حددهما بثقة عالية، وإذا لم يكن الصف واضحاً اسأل المعلم سؤالاً قصيراً وضع له خيارات مرشحة في candidateChoices ليختار منها بنقرة واحدة.',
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
      setClarificationResolved(!result.classification.needsClarification);
      setPasteStep('classified');
    } finally {
      setAnalyzing(false);
    }
  };

  const applyCandidateChoice = (choice: CurriculumIngestionChoiceCandidate) => {
    setClassification((prev) => ({
      ...prev,
      stage: choice.stage,
      grade: choice.grade,
      system: choice.system,
      subject: choice.subject,
      folder:
        choice.stage === 'الدبلومة التربوية (التربوي)'
          ? 'مذكرات وكتب التربوي'
          : prev.folder || 'المناهج الأساسية',
      needsClarification: false,
      confidence: 'high',
    }));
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

      setClassification(result.classification);
      const nextLessons = (result.lessons || []).map((l) => ({
        ...l,
        selected: true,
      }));
      setLessons(nextLessons);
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
      const data = (await resp.json()) as {
        extractedText?: string;
        warning?: string;
        error?: string;
        fileName?: string;
        fileMime?: string;
      };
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
          'اقرأ محتوى هذا الملف بالكامل، وحدد المسار الدراسي تلقائياً، وقسّمه إلى ذرات دروس منظمة إذا احتوى على أكثر من درس.',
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
          ? `المفاهيم الأساسية: ${l.keyConcepts.join(' · ')}`
          : '';
      const combinedDesc = [l.summary, conceptsLine].filter(Boolean).join('\n');
      return {
        id: makeId('lib'),
        title: l.title.trim() || l.lesson.trim() || `محتوى ${classification.subject}`,
        stage: classification.stage,
        grade: classification.grade,
        system: classification.system,
        subject: classification.subject,
        unit: l.unit.trim(),
        lesson: l.lesson.trim(),
        contentType: classification.contentType,
        folder: classification.folder.trim() || 'المناهج الأساسية',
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

  const handleSaveAll = async (andCreateExam = false) => {
    const itemsToSave = buildLibraryItemsFromDraft();
    if (itemsToSave.length === 0) {
      notify('error', 'يرجى تحديد درس واحد على الأقل للحفظ.');
      return;
    }
    setSaving(true);
    try {
      await saveMultipleLibraryItems(itemsToSave);
      await onSaved();
      notify(
        'success',
        `تم حفظ ${itemsToSave.length} ${itemsToSave.length === 1 ? 'محتوى' : 'ذرات دروس'} في المكتبة داخل (${classification.grade} · ${classification.subject}) للاعتماد عليه في الامتحانات.`
      );
      if (andCreateExam) {
        onSavedAndCreateExam(itemsToSave);
      } else {
        onClose();
      }
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ الدروس في المكتبة.'));
    } finally {
      setSaving(false);
    }
  };

  const selectedLessonsCount = lessons.filter((l) => l.selected !== false).length;
  const totalWords = lessons
    .filter((l) => l.selected !== false)
    .reduce((acc, l) => acc + countWords(l.extractedText), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0A192F] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C89B3C]/20 border border-[#C89B3C]/50 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-display font-bold truncate">
                إضافة نص كتابي ذكي للامتحانات والمكتبة
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                الصق النص أو امسكه من صورة/حافظة — والمنصة تحدد الصف والمادة تلقائياً أو تسألك باختيارات جاهزة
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
                لصق وإمساك النص فقط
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
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/10"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* MODE 1: PASTE-ONLY + TEXT CAPTURE + AUTO-DETECT OR GUIDED CHOICES */}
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
              accept=".pdf,.docx,.txt,.md"
              onChange={handleGrabDocumentText}
              className="hidden"
            />

            {/* Single Input Card: ONLY Paste / Grab Text Box */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  الصق النص الكتابي هنا فقط
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={extractingFile || analyzing}
                    onClick={() => void handleGrabClipboard()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-xs font-bold hover:opacity-95 disabled:opacity-50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>إمساك / لصق من الحافظة</span>
                  </button>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing}
                    onClick={() => pasteImageInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] bg-amber-50/60 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#D4AF37] px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>إمساك النص من صورة</span>
                  </button>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing}
                    onClick={() => pasteFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>إمساك من ملف PDF/Word</span>
                  </button>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing}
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

              <textarea
                rows={8}
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  if (pasteStep === 'classified') setPasteStep('input');
                }}
                placeholder="الصق هنا أي نص كتابي أو فقرة درس أو مذكرة — لا توجد أي خانات أخرى مطلوبة؛ اضغط تحليل بالأسفل وسيتعرف النظام تلقائياً على الصف والمادة أو يسألك باختيارات جاهزة..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500 tabular-nums">
                  {extractingFile
                    ? 'جاري إمساك واستخراج النص...'
                    : pasteText.trim()
                    ? `${countWords(pasteText)} كلمة جاهزة للتحليل`
                    : 'في انتظار لصق النص أو التقاطه...'}
                </span>

                <button
                  type="button"
                  disabled={analyzing || extractingFile || pasteText.trim().length < 15}
                  onClick={() => void handleAnalyzePasteText()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-white px-5 py-2.5 text-xs sm:text-sm font-bold disabled:opacity-50"
                >
                  {analyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  ) : (
                    <Wand2 className="w-4 h-4 text-[#D4AF37]" />
                  )}
                  <span>{analyzing ? 'جاري قراءة النص وتحديد الصف...' : 'قراءة النص وتحديد الصف تلقائياً'}</span>
                </button>
              </div>
            </div>

            {/* Step 2: Smart Detection Card OR 1-Tap Choice Clarification */}
            {pasteStep === 'classified' && lessons.length > 0 && (
              <div className="space-y-4">
                {classification.needsClarification && !clarificationResolved ? (
                  <div className="rounded-2xl border-2 border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/20 p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <HelpCircle className="w-6 h-6 text-[#C89B3C] shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white">
                          {classification.clarificationQuestion ||
                            'لم أتمكن من الجزم بالصف الدراسي والمادة بدقة — النص ده تبع إيه؟'}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          {classification.reasoning}
                        </p>
                      </div>
                    </div>

                    {/* Top Suggested Candidate Chips */}
                    {classification.candidateChoices && classification.candidateChoices.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          اختيارات مقترحة للنص (اضغط اختيار واحد):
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

                    {/* Full Quick Tap Pickers (Subject + Grade, zero typing) */}
                    <div className="pt-2 border-t border-amber-200/70 dark:border-amber-900/40 space-y-3">
                      <div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                          أو حدد المادة مباشرة بالضغط:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {subjectOptions.map((subj) => {
                            const active = classification.subject === subj;
                            return (
                              <button
                                key={subj}
                                type="button"
                                onClick={() => {
                                  const nextStage =
                                    subj === 'التربوي'
                                      ? 'الدبلومة التربوية (التربوي)'
                                      : classification.stage;
                                  const nextGrade =
                                    subj === 'التربوي'
                                      ? GRADES_BY_STAGE['الدبلومة التربوية (التربوي)'][0]
                                      : classification.grade;
                                  setClassification((prev) => ({
                                    ...prev,
                                    subject: subj,
                                    stage: nextStage,
                                    grade: nextGrade,
                                    system: defaultSystemForStage(nextStage),
                                  }));
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                  active
                                    ? 'bg-[#0A192F] text-white border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {subj}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                          وحدد الصف الدراسي بالضغط:
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                          {STAGES.flatMap((st) =>
                            (GRADES_BY_STAGE[st] || []).map((g) => {
                              const active = classification.grade === g;
                              return (
                                <button
                                  key={`${st}_${g}`}
                                  type="button"
                                  onClick={() => {
                                    setClassification((prev) => ({
                                      ...prev,
                                      stage: st,
                                      grade: g,
                                      system: defaultSystemForStage(st),
                                      subject:
                                        st === 'الدبلومة التربوية (التربوي)' &&
                                        subjectOptions.includes('التربوي')
                                          ? 'التربوي'
                                          : prev.subject,
                                    }));
                                    setClarificationResolved(true);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                                    active
                                      ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                                  }`}
                                >
                                  {g}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div>
                          <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                            تم تحديد مسار النص: {classification.grade} · {classification.subject}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {classification.stage} · {classification.system} · الدرس:{' '}
                            <strong>{lessons[0]?.lesson || lessons[0]?.title}</strong>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowManualTrackOverride((v) => !v)}
                        className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] underline"
                      >
                        {showManualTrackOverride ? 'إخفاء التعديل' : 'تغيير الصف أو المادة'}
                      </button>
                    </div>

                    {showManualTrackOverride && (
                      <div className="pt-3 border-t border-emerald-200 dark:border-emerald-900/40 space-y-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {subjectOptions.map((subj) => (
                            <button
                              key={subj}
                              type="button"
                              onClick={() =>
                                setClassification((prev) => ({
                                  ...prev,
                                  subject: subj,
                                  ...(subj === 'التربوي'
                                    ? {
                                        stage: 'الدبلومة التربوية (التربوي)',
                                        grade: GRADES_BY_STAGE['الدبلومة التربوية (التربوي)'][0],
                                        system: 'الدبلومة التربوية',
                                      }
                                    : {}),
                                }))
                              }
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
                        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                          {STAGES.flatMap((st) =>
                            (GRADES_BY_STAGE[st] || []).map((g) => (
                              <button
                                key={`ov_${st}_${g}`}
                                type="button"
                                onClick={() =>
                                  setClassification((prev) => ({
                                    ...prev,
                                    stage: st,
                                    grade: g,
                                    system: defaultSystemForStage(st),
                                  }))
                                }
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
                    )}
                  </div>
                )}

                {/* Ready Save Bar */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sharedWithStudents}
                      onChange={(e) => setSharedWithStudents(e.target.checked)}
                    />
                    <span>إتاحة هذا النص للطلاب أيضاً في مكتبتي التعليمية</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveAll(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-white px-4 py-2.5 text-xs font-bold disabled:opacity-50"
                    >
                      <Save className="w-4 h-4 text-[#D4AF37]" />
                      <span>{saving ? 'جاري الحفظ...' : 'حفظ في المكتبة للامتحانات'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveAll(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#b58a30] text-[#0A192F] px-4 py-2.5 text-xs font-bold disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>حفظ وإنشاء امتحان منه فوراً</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ================================================================= */
          /* MODE 2: CHAT + ATOMIC MULTI-LESSON BOOK SPLITTER                  */
          /* ================================================================= */
          <>
            {/* Mobile Switcher Tabs */}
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

            {/* Split Body */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
              {/* Chat Pane */}
              <div
                className={`${
                  mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
                } lg:col-span-6 flex-col min-h-0 border-l border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#081222]`}
              >
                {/* Chat Thread */}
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
                                    void handleSaveAll(true);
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
                          : 'جاري قراءة النص وتحديد المسار الدراسي وتكوين الذرات التعليمية...'}
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Composer */}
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
                      accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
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
                } lg:col-span-6 flex-col min-h-0 bg-white dark:bg-[#0D1B30]`}
              >
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                  {/* Detected Track Box */}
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
                          <span>جاهز للحفظ</span>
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
                            setClassification((prev) => ({
                              ...prev,
                              stage: st,
                              grade: firstGrade,
                              system: st === 'الدبلومة التربوية (التربوي)' ? 'الدبلومة التربوية' : prev.system,
                              subject: st === 'الدبلومة التربوية (التربوي)' ? 'التربوي' : prev.subject,
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>{st}</option>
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
                            <option key={g} value={g}>{g}</option>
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
                            <option key={s} value={s}>{s}</option>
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
                            <option key={s} value={s}>{s}</option>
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
                            <option key={t} value={t}>{t}</option>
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
                          {Array.from(new Set([...folderOptions, classification.folder])).filter(Boolean).map((f) => (
                            <option key={f} value={f}>{f}</option>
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
                        <span>إتاحة هذه الدروس في بوابة الطلاب</span>
                      </label>
                      {sharedWithStudents && groups.length > 0 && (
                        <span className="text-[11px] text-slate-500">
                          ({targetGroupIds.length === 0 ? 'متاح لكل مجموعات المسار' : `${targetGroupIds.length} مجموعة محددة`})
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Atomic Lessons List */}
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
                                  {isExpanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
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
                                    prev.map((x) =>
                                      x.id === atom.id ? { ...x, extractedText: e.target.value } : x
                                    )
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

                {/* Footer Save Bar */}
                <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#091426] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="text-xs text-slate-500">
                    {selectedLessonsCount > 0 ? (
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          سيتم حفظ {selectedLessonsCount}{' '}
                          {selectedLessonsCount === 1 ? 'ذرة تعليمية' : 'ذرات تعليمية'} في المكتبة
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
                      onClick={() => void handleSaveAll(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-white px-4 py-2 text-xs font-bold min-h-[40px] disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{saving ? 'جاري الحفظ...' : 'حفظ في المكتبة'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving || selectedLessonsCount === 0}
                      onClick={() => void handleSaveAll(true)}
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
      </div>
    </div>
  );
};
