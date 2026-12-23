import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  History,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  Presentation,
  Scissors,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { copyTextSafely, safeParseJsonResponse } from '../lib/clipboard';
import {
  cleanAndStructureArabicText,
  getLevelGenerationConfig,
  type LessonLevelMode,
} from '../lib/lessonPackEnhancers';
import {
  analyzeSourceOutline,
  buildAudioChapters,
  buildContinuationPosterPage,
  buildEssayAppendixPosterPage,
  buildWhatsappShareMessage,
  exportLessonPackDocx,
  exportLessonPackPptx,
  exportPrintableFlashcardsPdf,
  extractEssayAppendixItems,
  type EssayAppendixItem,
} from '../lib/lessonPackExporters';
import {
  makeId,
  saveExamWithSealedAnswerKey,
  saveLibraryItem,
  savePublishedPosterDeck,
  saveQuestionBankItem,
} from '../services/platformService';
import {
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  type Exam,
  type LibraryItem,
  type PlatformSettings,
  type QuestionItem,
  type StageType,
} from '../types';
import type { PosterDeckBlueprint, PosterEdition, PosterPage } from '../types/poster';
import { LessonChainStudioDrawer, type ChainTabId } from './LessonChainStudioDrawer';
import { LessonReviewGameModal } from './LessonReviewGameModal';
import { PosterPdfBookletModal } from './poster/PosterStudyToolkit';

interface OneClickLessonHubModalProps {
  open: boolean;
  onClose: () => void;
  settings?: PlatformSettings;
  onOpenInfographics: () => void;
  onOpenExams: () => void;
  onRefresh?: () => Promise<void>;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

interface UploadedChunkFile {
  id: string;
  name: string;
  text: string;
  charCount: number;
}

interface PackResult {
  id?: string;
  createdAt?: string;
  title: string;
  stage?: StageType;
  grade?: string;
  subject?: string;
  sourceText: string;
  unit: string;
  lesson: string;
  posterId?: string;
  librarySaved: boolean;
  flashcardsCount: number;
  quickCards: string[];
  posterPagesCount: number | null;
  coveragePct: number | null;
  sourceChars: number;
  blueprint?: PosterDeckBlueprint;
  essayAppendix: EssayAppendixItem[];
  examQuestions: QuestionItem[];
  examSavedTitle?: string;
  bankSavedCount: number;
  posterError?: string;
  examError?: string;
  levelMode?: LessonLevelMode;
}

interface ConversionPreset {
  id: string;
  name: string;
  stage: StageType;
  grade: string;
  subject: string;
  optInfographic: boolean;
  optEssayAppendix: boolean;
  optAutoExam: boolean;
  optFlashcards: boolean;
  shareStudents: boolean;
  density: 'balanced' | 'dense' | 'detailed';
  examCountMode: 'auto' | 10 | 15 | 20 | 25;
  levelMode?: LessonLevelMode;
}

const PACK_HISTORY_KEY = 'mr_aboo_lesson_pack_history_v1';
const PACK_PRESETS_KEY = 'mr_aboo_lesson_pack_presets_v1';

function loadPackHistory(): PackResult[] {
  try {
    const raw = localStorage.getItem(PACK_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PackResult[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePackHistorySafe(items: PackResult[]): PackResult[] {
  const trimmed = items.slice(0, 10);
  for (let limit = trimmed.length; limit >= 1; limit--) {
    try {
      const candidate = trimmed.slice(0, limit);
      localStorage.setItem(PACK_HISTORY_KEY, JSON.stringify(candidate));
      return candidate;
    } catch {
      // retry with fewer entries if storage quota is tight
    }
  }
  return trimmed;
}

function loadPresets(): ConversionPreset[] {
  try {
    const raw = localStorage.getItem(PACK_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ConversionPreset[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const OneClickLessonHubModal: React.FC<OneClickLessonHubModalProps> = ({
  open,
  onClose,
  settings,
  onOpenInfographics,
  onOpenExams,
  onRefresh,
  notify,
}) => {
  const defaultStage: StageType = STAGES.includes('المرحلة الإعدادية')
    ? 'المرحلة الإعدادية'
    : STAGES[0];
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<StageType>(defaultStage);
  const [grade, setGrade] = useState<string>(
    GRADES_BY_STAGE[defaultStage]?.[1] || GRADES_BY_STAGE[defaultStage]?.[0] || ''
  );
  const [subject, setSubject] = useState<string>(
    settings?.subjects?.[0] || SUBJECTS[0] || 'الدراسات الاجتماعية'
  );
  const [unitName, setUnitName] = useState('');
  const [lessonName, setLessonName] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedChunkFile[]>([]);
  const [manualText, setManualText] = useState('');
  const [extractingFile, setExtractingFile] = useState(false);
  const [shareStudents, setShareStudents] = useState(true);

  // Output checkboxes & density/exam settings
  const [optInfographic, setOptInfographic] = useState(true);
  const [optEssayAppendix, setOptEssayAppendix] = useState(true);
  const [optAutoExam, setOptAutoExam] = useState(true);
  const [optFlashcards, setOptFlashcards] = useState(true);
  const [density, setDensity] = useState<'balanced' | 'dense' | 'detailed'>('balanced');
  const [levelMode, setLevelMode] = useState<LessonLevelMode>('standard');
  const [examCountMode, setExamCountMode] = useState<'auto' | 10 | 15 | 20 | 25>('auto');

  // History & Presets
  const [historyOpen, setHistoryOpen] = useState(false);
  const [packHistory, setPackHistory] = useState<PackResult[]>(() => loadPackHistory());
  const [presets, setPresets] = useState<ConversionPreset[]>(() => loadPresets());
  const [newPresetName, setNewPresetName] = useState('');
  const [savingPresetOpen, setSavingPresetOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progressNote, setProgressNote] = useState('');
  const [result, setResult] = useState<PackResult | null>(null);

  // Chained Studio Drawer & Interactive Review Games
  const [chainOpen, setChainOpen] = useState(false);
  const [chainInitialTab, setChainInitialTab] = useState<ChainTabId>('prep');
  const [gameOpen, setGameOpen] = useState(false);

  // Voice Dictation (SpeechRecognition)
  const [dictating, setDictating] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // PDF Booklet modal edition selector
  const [pdfModalEdition, setPdfModalEdition] = useState<PosterEdition | null>(null);
  const [exportingDocx, setExportingDocx] = useState<null | 'full' | 'student' | 'pocket'>(null);
  const [exportingPptx, setExportingPptx] = useState(false);
  const [exportingCardsPdf, setExportingCardsPdf] = useState(false);

  // Continuation page inline state
  const [appendOpen, setAppendOpen] = useState(false);
  const [appendTitle, setAppendTitle] = useState('');
  const [appendText, setAppendText] = useState('');
  const [appendingBusy, setAppendingBusy] = useState(false);

  // Chapter audio playback
  const [audioChapterIdx, setAudioChapterIdx] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Merge uploaded files (in user-chosen order) + manual pasted text cleanly
  const mergedText = useMemo(() => {
    const parts: string[] = [];
    uploadedFiles.forEach((f, idx) => {
      if (f.text.trim()) {
        parts.push(
          uploadedFiles.length > 1
            ? `### جزء ${idx + 1}: ${f.name.replace(/\.[^.]+$/, '')}\n${f.text.trim()}`
            : f.text.trim()
        );
      }
    });
    if (manualText.trim()) parts.push(manualText.trim());
    return parts.join('\n\n').trim();
  }, [uploadedFiles, manualText]);

  const outline = useMemo(() => analyzeSourceOutline(mergedText), [mergedText]);

  const audioChapters = useMemo(
    () => (result ? buildAudioChapters(result.blueprint, result.sourceText) : []),
    [result]
  );

  const whatsappMessage = useMemo(() => {
    if (!result) return '';
    return buildWhatsappShareMessage({
      title: result.title,
      subject,
      grade: grade || 'الكل',
      teacherName: settings?.teacherName || 'MR. Ahmed Aboo',
      pagesCount: result.posterPagesCount,
      flashcardsCount: result.flashcardsCount,
      examQuestionsCount: result.examQuestions.length,
      unit: result.unit,
      lesson: result.lesson,
    });
  }, [result, subject, grade, settings?.teacherName]);

  useEffect(() => {
    if (!open) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
      setDictating(false);
      setIsSpeaking(false);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
  }, [open]);

  if (!open) return null;

  const gradeOptions = GRADES_BY_STAGE[stage] || [];

  const handleStageChange = (nextStage: StageType) => {
    setStage(nextStage);
    const list = GRADES_BY_STAGE[nextStage] || [];
    setGrade(list[0] || '');
  };

  const handleFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    setExtractingFile(true);
    const added: UploadedChunkFile[] = [];
    const failedNames: string[] = [];
    try {
      const headers = await getAuthHeader();
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        setProgressNote(
          `جاري قراءة الملف (${i + 1} من ${fileList.length}): «${file.name}» كاملاً من أول صفحة لآخر صفحة...`
        );
        try {
          const fd = new FormData();
          fd.append('file', file);
          const resp = await fetch('/api/library/extract', {
            method: 'POST',
            headers: { ...headers },
            body: fd,
          });
          const data = await safeParseJsonResponse<{
            extractedText?: string;
            warning?: string;
            error?: string;
            fileName?: string;
          }>(resp);
          if (resp.ok && data.extractedText?.trim()) {
            const cleaned = data.extractedText.trim();
            added.push({
              id: makeId('f'),
              name: data.fileName || file.name,
              text: cleaned,
              charCount: cleaned.length,
            });
          } else {
            failedNames.push(file.name);
          }
        } catch {
          failedNames.push(file.name);
        }
      }

      if (added.length > 0) {
        setUploadedFiles((prev) => [...prev, ...added]);
        if (!title.trim()) {
          setTitle(added[0].name.replace(/\.[^.]+$/, '').slice(0, 80));
        }
        const totalCharsAdded = added.reduce((acc, f) => acc + f.charCount, 0);
        notify?.(
          'success',
          `تم استخراج ${added.length} ملف/صورة بالكامل (${totalCharsAdded.toLocaleString('en-US')} حرف).`
        );
      }
      if (failedNames.length > 0) {
        notify?.('error', `تعذر قراءة الملفات التالية: ${failedNames.join('، ')}`);
      }
    } finally {
      setExtractingFile(false);
      setProgressNote('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const moveFile = (idx: number, dir: -1 | 1) => {
    setUploadedFiles((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleCleanText = () => {
    if (!manualText.trim() && uploadedFiles.length === 0) {
      notify?.('info', 'الصق نص الدرس أولاً أو ارفع ملفاً لتنظيفه وترتيبه.');
      return;
    }
    if (manualText.trim()) {
      const report = cleanAndStructureArabicText(manualText);
      setManualText(report.cleanedText);
      notify?.('success', report.summaryMessage);
    }
    if (uploadedFiles.length > 0) {
      let totalRemoved = 0;
      setUploadedFiles((prev) =>
        prev.map((f) => {
          const r = cleanAndStructureArabicText(f.text);
          totalRemoved += r.removedDuplicates + r.removedEmptyOrNoise;
          return { ...f, text: r.cleanedText, charCount: r.cleanedText.length };
        })
      );
      if (!manualText.trim()) {
        notify?.(
          'success',
          totalRemoved > 0
            ? `تم تنظيف الملفات المرفوعة وإزالة ${totalRemoved} سطر مكرر/فاصل زائد.`
            : 'النصوص المرفوعة مرتّبة ونظيفة بالفعل!'
        );
      }
    }
  };

  const toggleDictation = () => {
    if (dictating) {
      recognitionRef.current?.stop();
      setDictating(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>; resultIndex: number }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>; resultIndex: number }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = typeof window !== 'undefined' ? win.SpeechRecognition || win.webkitSpeechRecognition : undefined;
    if (!SR) {
      notify?.('info', 'متصفحك الحالي لا يدعم الإملاء الصوتي المباشر (جرّب Google Chrome أو Edge).');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'ar-EG';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        let added = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            added += `${ev.results[i][0].transcript.trim()} `;
          }
        }
        if (added.trim()) {
          setManualText((prev) => (prev.trim() ? `${prev.trim()}\n${added.trim()}` : added.trim()));
        }
      };
      rec.onerror = () => {
        setDictating(false);
        notify?.('error', 'توقف الميكروفون أو لم يُسمح بالوصول إليه.');
      };
      rec.onend = () => {
        setDictating(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setDictating(true);
      notify?.('info', 'جاري الاستماع... تحدّث بالعامية أو الفصحى وسيُكتب كلامك مباشرة.');
    } catch {
      setDictating(false);
      notify?.('error', 'تعذر تشغيل الإملاء الصوتي الآن.');
    }
  };

  const handleGenerateAll = async () => {
    const cleanText = mergedText.trim();
    if (cleanText.length < 25) {
      notify?.('info', 'الصق نص الدرس كاملاً أو ارفع ملفاً/صوراً ليتم تحويلها بنجاح.');
      return;
    }
    const cleanTitle =
      title.trim() ||
      outline.headings[0]?.slice(0, 70) ||
      cleanText
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.length >= 4)
        ?.slice(0, 70) ||
      'درس جديد';

    setBusy(true);
    setResult(null);
    setAudioChapterIdx(0);
    setIsSpeaking(false);

    const now = new Date().toISOString();
    const itemId = makeId('lib');
    let librarySaved = false;
    let posterId: string | undefined;
    let posterPagesCount: number | null = null;
    let coveragePct: number | null = null;
    let generatedBlueprint: PosterDeckBlueprint | undefined;
    let posterError: string | undefined;
    let essayAppendix: EssayAppendixItem[] = [];
    let examQuestions: QuestionItem[] = [];
    let examSavedTitle: string | undefined;
    let bankSavedCount = 0;
    let examError: string | undefined;

    // 1. Flashcards (comprehensive up to 80 cards)
    const quickLines = optFlashcards
      ? Array.from(
          new Set(
            cleanText
              .split(/[\n.!؟]+/)
              .map((s) => s.trim())
              .filter((s) => s.length >= 16 && s.length <= 220)
          )
        ).slice(0, 80)
      : [];
    if (quickLines.length > 0) {
      try {
        localStorage.setItem(
          `quick_cards_${itemId}`,
          JSON.stringify({ title: cleanTitle, cards: quickLines, updatedAt: now })
        );
      } catch {
        // ignore storage errors
      }
    }

    // 2. Save full source lesson in Library (with unit & lesson curriculum link)
    setProgressNote('1/4 جاري حفظ النص الكامل وربطه بخطة المنهج بالمكتبة...');
    try {
      const libItem: LibraryItem = {
        id: itemId,
        title: cleanTitle,
        stage,
        grade: grade || 'الكل',
        system: 'عام',
        subject,
        unit: unitName.trim() || undefined,
        lesson: lessonName.trim() || undefined,
        contentType: 'مذكرة / درس',
        extractedText: cleanText,
        fileName: uploadedFiles.length > 0 ? uploadedFiles.map((f) => f.name).join(' + ') : undefined,
        sharedWithStudents: shareStudents,
        createdAt: now,
        updatedAt: now,
      };
      await saveLibraryItem(libItem);
      librarySaved = true;
    } catch {
      notify?.('error', 'تعذر حفظ الدرس في المكتبة، جاري إكمال باقي المخرجات...');
    }

    const headers = await getAuthHeader();
    const levelCfg = getLevelGenerationConfig(levelMode);

    // 3. Generate complete zero-truncation multi-page Infographic Blueprint (+ Essay Appendix page)
    if (optInfographic) {
      setProgressNote('2/4 جاري تحويل كامل المحتوى لمذكرة إنفوجرافيك وPDF متعددة الصفحات بدون حذف...');
      try {
        const resp = await fetch('/api/poster-studio/compose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            text: cleanText,
            mode: 'final_revision',
            title: cleanTitle,
            subject,
            grade: grade || 'الكل',
            stage,
            term: 'الترم الأول 2026 / 2027',
            teacherName: settings?.teacherName || 'MR. Ahmed Aboo',
            teacherSubtitle: `معلم ${subject} · ${levelCfg.label}`,
            phonePrimary: settings?.phones?.[0] || '',
            themeId: 'royal_navy_gold',
            includeAnswerKey: true,
            density: levelCfg.densityOverride || density,
            fidelityMode: levelCfg.fidelityMode,
            targetPages: 0,
            pageSize: 'a4_portrait',
            includeIllustrations: true,
          }),
        });
        const data = await safeParseJsonResponse<{ blueprint?: PosterDeckBlueprint; error?: string }>(resp);
        if (resp.ok && data.blueprint && Array.isArray(data.blueprint.pages) && data.blueprint.pages.length > 0) {
          generatedBlueprint = data.blueprint;
          coveragePct = data.blueprint.auditReport?.distributionRatioPct ?? 100;
        } else {
          posterError = data.error || 'تعذر توليد الإنفوجرافيك تلقائياً الآن';
        }
      } catch {
        posterError = 'تعذر الاتصال بخدمة تصميم الإنفوجرافيك الآن';
      }
    }

    // 4. Essay & Recall Appendix (extracted across the ENTIRE source + blueprint tricks)
    if (optEssayAppendix) {
      setProgressNote('3/4 جاري إعداد ملحق الأسئلة المقالية والتعليل والتريكات الشاملة...');
      essayAppendix = extractEssayAppendixItems(cleanText, generatedBlueprint);
      if (generatedBlueprint && essayAppendix.length > 0) {
        const appendixPage = buildEssayAppendixPosterPage(essayAppendix, generatedBlueprint);
        const nextPages = [...generatedBlueprint.pages, appendixPage].map((p, i, arr) => ({
          ...p,
          pageNumber: i + 1,
          totalBookletPagesLabel: `${arr.length} صفحة`,
        }));
        generatedBlueprint = { ...generatedBlueprint, pages: nextPages };
      }
    }

    if (generatedBlueprint) {
      posterPagesCount = generatedBlueprint.pages.length;
      posterId = makeId('poster');
      try {
        await savePublishedPosterDeck({
          id: posterId,
          title: cleanTitle.slice(0, 200),
          subject,
          stage,
          grade: grade || 'الكل',
          term: '',
          unit: unitName.trim() || undefined,
          lesson: lessonName.trim() || undefined,
          audience: 'school',
          sharedWithStudents: shareStudents,
          sharedWithDiploma: false,
          blueprint: generatedBlueprint,
          pageCount: generatedBlueprint.pages.length,
          createdAt: now,
          updatedAt: now,
        });
      } catch {
        // blueprint still available locally for instant PDF/DOCX/PPTX export
      }
    }

    // 5. Auto-generate complete Exam + Sealed Answer Key + save to Question Bank
    if (optAutoExam) {
      setProgressNote('4/4 جاري توليد امتحان كامل بنموذج إجابته وحفظه في بنك الأسئلة...');
      try {
        const targetCount =
          examCountMode === 'auto'
            ? Math.min(25, Math.max(10, Math.round(outline.wordCount / 90)))
            : examCountMode;
        const examResp = await fetch('/api/ai/generate-exam', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            stage,
            grade: grade || 'الكل',
            system: 'عام',
            subject,
            unit: unitName.trim() || undefined,
            lesson: lessonName.trim() || undefined,
            sourceText: cleanText,
            questionCount: targetCount,
            questionTypes: ['اختر من متعدد', 'صح أم خطأ', 'مقالي قصير'],
            totalMarks: targetCount * 2,
            difficultyMix: levelCfg.difficultyMix,
            strictSourceOnly: true,
          }),
        });
        const examData = await safeParseJsonResponse<{ questions?: QuestionItem[]; error?: string }>(examResp);
        if (examResp.ok && Array.isArray(examData.questions) && examData.questions.length > 0) {
          examQuestions = examData.questions;
          const examId = makeId('exam');
          const totalMarks = examQuestions.reduce((acc, q) => acc + (Number(q.points) || 2), 0);
          const examDraft: Exam = {
            id: examId,
            title: `امتحان شامل — ${cleanTitle}`,
            examPurpose: 'exam',
            stage,
            grade: grade || 'الكل',
            system: 'عام',
            subject,
            unit: unitName.trim() || undefined,
            lesson: lessonName.trim() || undefined,
            totalMarks,
            durationMinutes: Math.max(20, Math.round(examQuestions.length * 2)),
            questionCount: examQuestions.length,
            questions: examQuestions,
            published: false,
            blueprint: { sourceLibraryIds: librarySaved ? [itemId] : [] },
            createdAt: now,
          };
          const answerItems = examQuestions.map((q) => ({
            id: q.id,
            type: q.type,
            correctAnswer: q.correctAnswer || '',
            explanation: q.explanation,
            points: Number(q.points) || 2,
            skill: q.skill,
            lesson: lessonName.trim() || q.lesson,
            unit: unitName.trim() || q.unit,
            prompt: q.prompt,
            difficulty: q.difficulty,
          }));
          await saveExamWithSealedAnswerKey(examDraft, answerItems);
          examSavedTitle = examDraft.title;

          // Save every question cleanly into the Question Bank
          for (const q of examQuestions) {
            try {
              await saveQuestionBankItem({
                ...q,
                id: makeId('qb'),
                correctAnswer: q.correctAnswer || '',
                grade: grade || 'الكل',
                subject,
                unit: unitName.trim() || undefined,
                lesson: lessonName.trim() || undefined,
                sourceTitle: cleanTitle,
                createdAt: now,
              });
              bankSavedCount++;
            } catch {
              // continue saving remaining questions
            }
          }
        } else {
          examError = examData.error || 'تعذر توليد الامتحان تلقائياً الآن';
        }
      } catch {
        examError = 'تعذر الاتصال بخدمة توليد الامتحان الآن';
      }
    }

    const finalPack: PackResult = {
      id: itemId,
      createdAt: now,
      title: cleanTitle,
      stage,
      grade: grade || 'الكل',
      subject,
      sourceText: cleanText,
      unit: unitName.trim(),
      lesson: lessonName.trim(),
      posterId,
      librarySaved,
      flashcardsCount: quickLines.length,
      quickCards: quickLines,
      posterPagesCount,
      coveragePct,
      sourceChars: cleanText.length,
      blueprint: generatedBlueprint,
      essayAppendix,
      examQuestions,
      examSavedTitle,
      bankSavedCount,
      posterError,
      examError,
      levelMode,
    };
    setResult(finalPack);
    setPackHistory((prev) => savePackHistorySafe([finalPack, ...prev.filter((h) => h.id !== finalPack.id)]));

    if (onRefresh) await onRefresh();

    notify?.(
      'success',
      `تم تجهيز الحزمة الكاملة «${cleanTitle}» بنجاح! اختر الصيغة التي تريد تنزيلها الآن (PDF / Word / PowerPoint / واتساب / صوت).`
    );
    setProgressNote('');
    setBusy(false);
  };

  const handleExportDocx = async (mode: 'full' | 'student' | 'pocket') => {
    if (!result) return;
    setExportingDocx(mode);
    try {
      await exportLessonPackDocx({
        title: result.title,
        subject: result.subject || subject,
        grade: result.grade || grade || 'الكل',
        teacherName: settings?.teacherName || 'MR. Ahmed Aboo',
        phone: settings?.phones?.[0],
        rawText: result.sourceText,
        blueprint: result.blueprint,
        essayAppendix: result.essayAppendix,
        examQuestions: result.examQuestions,
        studentPracticeMode: mode === 'student',
        pocketRevisionMode: mode === 'pocket',
      });
      notify?.(
        'success',
        mode === 'pocket'
          ? 'تم تنزيل ملف Word (مراجعة ليلة الامتحان المركّزة) بنجاح!'
          : mode === 'student'
          ? 'تم تنزيل ملف Word (نسخة الطالب المفرّغة) بنجاح!'
          : 'تم تنزيل ملف Word الكامل القابل للتعديل بنجاح!'
      );
    } catch {
      notify?.('error', 'حدث خطأ أثناء إنشاء ملف Word.');
    } finally {
      setExportingDocx(null);
    }
  };

  const handleExportFlashcardsPdf = async () => {
    if (!result) return;
    const cardsFromAppendix = (result.essayAppendix || []).map((it) => ({
      front: `[${it.category}] ${it.prompt}`,
      back: it.answer,
    }));
    const cardsFromLines = (result.quickCards || []).map((line) => ({ front: line }));
    const mergedCards = cardsFromAppendix.length > 0 ? [...cardsFromAppendix, ...cardsFromLines] : cardsFromLines;
    if (mergedCards.length === 0) {
      notify?.('info', 'لا توجد بطاقات مراجعة في هذه الحزمة لتصديرها.');
      return;
    }
    setExportingCardsPdf(true);
    try {
      const sheets = await exportPrintableFlashcardsPdf({
        title: result.title,
        subject: result.subject || subject,
        grade: result.grade || grade || 'الكل',
        teacherName: settings?.teacherName || 'MR. Ahmed Aboo',
        cards: mergedCards,
      });
      notify?.('success', `تم تنزيل ملف PDF بطاقات للقصّ والطباعة (${mergedCards.length} بطاقة / ${sheets} ورقة A4)!`);
    } catch {
      notify?.('error', 'تعذر إنشاء ملف PDF بطاقات المراجعة.');
    } finally {
      setExportingCardsPdf(false);
    }
  };

  const handleSavePreset = () => {
    const cleanName = newPresetName.trim();
    if (!cleanName) return;
    const next: ConversionPreset = {
      id: makeId('preset'),
      name: cleanName.slice(0, 40),
      stage,
      grade,
      subject,
      optInfographic,
      optEssayAppendix,
      optAutoExam,
      optFlashcards,
      shareStudents,
      density,
      examCountMode,
      levelMode,
    };
    const updated = [next, ...presets.filter((p) => p.name !== next.name)].slice(0, 8);
    setPresets(updated);
    try {
      localStorage.setItem(PACK_PRESETS_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
    setNewPresetName('');
    setSavingPresetOpen(false);
    notify?.('success', `تم حفظ قالب التحويل «${next.name}» بنجاح!`);
  };

  const handleApplyPreset = (preset: ConversionPreset) => {
    setStage(preset.stage);
    setGrade(preset.grade);
    setSubject(preset.subject);
    setOptInfographic(preset.optInfographic);
    setOptEssayAppendix(preset.optEssayAppendix);
    setOptAutoExam(preset.optAutoExam);
    setOptFlashcards(preset.optFlashcards);
    setShareStudents(preset.shareStudents);
    setDensity(preset.density);
    setExamCountMode(preset.examCountMode);
    if (preset.levelMode) setLevelMode(preset.levelMode);
    notify?.('info', `تم تطبيق قالب «${preset.name}»!`);
  };

  const handleDeletePreset = (id: string) => {
    const updated = presets.filter((p) => p.id !== id);
    setPresets(updated);
    try {
      localStorage.setItem(PACK_PRESETS_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handleDeleteHistoryItem = (id?: string) => {
    if (!id) return;
    const updated = packHistory.filter((h) => h.id !== id);
    setPackHistory(updated);
    try {
      localStorage.setItem(PACK_HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handleExportPptx = async () => {
    if (!result) return;
    setExportingPptx(true);
    try {
      const slides = await exportLessonPackPptx({
        title: result.title,
        subject,
        grade: grade || 'الكل',
        teacherName: settings?.teacherName || 'MR. Ahmed Aboo',
        phone: settings?.phones?.[0],
        blueprint: result.blueprint,
        essayAppendix: result.essayAppendix,
        examQuestions: result.examQuestions,
      });
      notify?.('success', `تم تنزيل عرض PowerPoint كامل (${slides} شريحة) بنجاح!`);
    } catch {
      notify?.('error', 'حدث خطأ أثناء إنشاء عرض PowerPoint.');
    } finally {
      setExportingPptx(false);
    }
  };

  const handleAppendContinuationPage = async () => {
    if (!result?.blueprint || appendText.trim().length < 10) {
      notify?.('info', 'اكتب أو الصق النص الإضافي الذي تريد إلحاقه بالمذكرة.');
      return;
    }
    setAppendingBusy(true);
    try {
      const extraPage = buildContinuationPosterPage(appendText.trim(), result.blueprint, appendTitle);
      const updatedPages = [...result.blueprint.pages, extraPage].map((p, i, arr) => ({
        ...p,
        pageNumber: i + 1,
        totalBookletPagesLabel: `${arr.length} صفحة`,
      }));
      const updatedBlueprint: PosterDeckBlueprint = {
        ...result.blueprint,
        pages: updatedPages,
      };
      const updatedSource = `${result.sourceText}\n\n${appendText.trim()}`;
      const posterId = result.posterId || makeId('poster');
      const now = new Date().toISOString();
      await savePublishedPosterDeck({
        id: posterId,
        title: result.title.slice(0, 200),
        subject,
        stage,
        grade: grade || 'الكل',
        term: '',
        unit: result.unit || undefined,
        lesson: result.lesson || undefined,
        audience: 'school',
        sharedWithStudents: shareStudents,
        sharedWithDiploma: false,
        blueprint: updatedBlueprint,
        pageCount: updatedPages.length,
        createdAt: now,
        updatedAt: now,
      });

      const updatedPack: PackResult = {
        ...result,
        posterId,
        sourceText: updatedSource,
        sourceChars: updatedSource.length,
        blueprint: updatedBlueprint,
        posterPagesCount: updatedPages.length,
      };
      setResult(updatedPack);
      setPackHistory((prev) =>
        savePackHistorySafe([updatedPack, ...prev.filter((h) => h.id !== updatedPack.id)])
      );
      setAppendTitle('');
      setAppendText('');
      setAppendOpen(false);
      notify?.('success', `تمت إضافة صفحة التكملة رقم ${updatedPages.length} وتحديث المذكرة فوراً!`);
    } catch {
      notify?.('error', 'تعذر حفظ صفحة التكملة الآن.');
    } finally {
      setAppendingBusy(false);
    }
  };

  const handleAppendCustomPosterPage = async (page: PosterPage, extraSourceText?: string) => {
    if (!result?.blueprint) return;
    const updatedPages = [...result.blueprint.pages, page].map((p, i, arr) => ({
      ...p,
      pageNumber: i + 1,
      totalBookletPagesLabel: `${arr.length} صفحة`,
    }));
    const updatedBlueprint: PosterDeckBlueprint = {
      ...result.blueprint,
      pages: updatedPages,
    };
    const updatedSource = extraSourceText?.trim()
      ? `${result.sourceText}\n\n${extraSourceText.trim()}`
      : result.sourceText;
    const posterId = result.posterId || makeId('poster');
    const now = new Date().toISOString();
    await savePublishedPosterDeck({
      id: posterId,
      title: result.title.slice(0, 200),
      subject: result.subject || subject,
      stage: result.stage || stage,
      grade: result.grade || grade || 'الكل',
      term: '',
      unit: result.unit || undefined,
      lesson: result.lesson || undefined,
      audience: 'school',
      sharedWithStudents: shareStudents,
      sharedWithDiploma: false,
      blueprint: updatedBlueprint,
      pageCount: updatedPages.length,
      createdAt: now,
      updatedAt: now,
    });
    const updatedPack: PackResult = {
      ...result,
      posterId,
      sourceText: updatedSource,
      sourceChars: updatedSource.length,
      blueprint: updatedBlueprint,
      posterPagesCount: updatedPages.length,
    };
    setResult(updatedPack);
    setPackHistory((prev) =>
      savePackHistorySafe([updatedPack, ...prev.filter((h) => h.id !== updatedPack.id)])
    );
  };

  const speakChapter = (idx: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify?.('info', 'متصفحك الحالي لا يدعم القراءة الصوتية المباشرة.');
      return;
    }
    const ch = audioChapters[idx];
    if (!ch) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(ch.spokenText);
    utt.lang = 'ar-EG';
    utt.rate = 0.96;
    utt.onend = () => {
      if (idx + 1 < audioChapters.length) {
        setAudioChapterIdx(idx + 1);
        speakChapter(idx + 1);
      } else {
        setIsSpeaking(false);
      }
    };
    utt.onerror = () => setIsSpeaking(false);
    setAudioChapterIdx(idx);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utt);
  };

  const togglePlayAudio = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      speakChapter(audioChapterIdx);
    }
  };

  const handleCopyWhatsapp = async () => {
    const ok = await copyTextSafely(whatsappMessage);
    if (ok) notify?.('success', 'تم نسخ رسالة الواتساب الجاهزة للطلاب بنجاح!');
  };

  const resetForm = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTitle('');
    setUnitName('');
    setLessonName('');
    setUploadedFiles([]);
    setManualText('');
    setResult(null);
    setProgressNote('');
    setAppendOpen(false);
    setIsSpeaking(false);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start justify-center p-2.5 sm:p-5 overflow-y-auto no-print"
        onClick={onClose}
      >
        <div
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-4xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-4"
        >
          {/* Header */}
          <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37] text-[#0A192F] flex items-center justify-center shrink-0">
                <Wand2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-display font-black text-[#FDE68A]">
                  المركز الشامل لتحويل النصوص والملفات (كل شيء كامل بضغطة)
                </h3>
                <p className="text-[11px] text-slate-300">
                  ارفع عدة ملفات أو صور أو الصق النص ← يخرج لك PDF كامل + Word + PowerPoint + امتحان + ملحق مقالي + صوت + واتساب
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {packHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                    historyOpen
                      ? 'bg-[#D4AF37] text-[#0A192F] border-[#D4AF37]'
                      : 'border-white/25 text-[#FDE68A] hover:bg-white/10'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>الحزم السابقة ({packHistory.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4 text-xs">
            {historyOpen && (
              <div className="rounded-xl border border-[#C89B3C]/50 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-[#0A192F] dark:text-[#FDE68A] inline-flex items-center gap-1.5">
                    <History className="w-4 h-4 text-[#C89B3C]" />
                    <span>سجل آخر الحزم المحوّلة (اضغط لفتحها وإعادة التصدير أو الإضافة عليها)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="text-[11px] font-bold text-slate-500 hover:underline"
                  >
                    إغلاق السجل
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5">
                  {packHistory.map((item) => (
                    <div
                      key={item.id || item.title}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                            window.speechSynthesis.cancel();
                          }
                          setResult(item);
                          setAudioChapterIdx(0);
                          setIsSpeaking(false);
                          if (item.stage) setStage(item.stage);
                          if (item.grade) setGrade(item.grade);
                          if (item.subject) setSubject(item.subject);
                          setLevelMode(item.levelMode || 'standard');
                          setHistoryOpen(false);
                        }}
                        className="text-right min-w-0 flex-1"
                      >
                        <p className="font-black text-slate-900 dark:text-white truncate">{item.title}</p>
                        <p className="text-[10.5px] text-slate-500 tabular-nums">
                          {item.subject || subject} · {item.posterPagesCount ? `${item.posterPagesCount} ص` : 'نص'} · {item.examQuestions.length} س · {item.flashcardsCount} بطاقة
                          {item.createdAt ? ` · ${item.createdAt.slice(0, 10)}` : ''}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistoryItem(item.id)}
                        className="p-1.5 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        aria-label="حذف من السجل"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result ? (
              <div className="space-y-4">
                {/* Summary Banner */}
                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-black text-sm">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>اكتملت حزمة «{result.title}» بالكامل</span>
                    </div>
                    {result.coveragePct !== null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 text-white px-3 py-1 text-[11px] font-black tabular-nums">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>تغطية المحتوى: {result.coveragePct}%</span>
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-bold">
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-2.5 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        {result.librarySaved ? `بالمكتبة (${result.sourceChars.toLocaleString('en-US')} ح)` : 'غير محفوظ'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-2.5 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                      <span className="tabular-nums truncate">
                        {result.posterPagesCount ? `مذكرة: ${result.posterPagesCount} ص` : result.posterError || 'غير مفعّل'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-2.5 flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="tabular-nums truncate">
                        {result.examQuestions.length > 0
                          ? `امتحان: ${result.examQuestions.length} س (${result.bankSavedCount} بالبنك)`
                          : result.examError || 'غير مفعّل'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-2.5 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="tabular-nums truncate">
                        {result.essayAppendix.length} مقالي · {result.flashcardsCount} بطاقة
                      </span>
                    </div>
                  </div>
                </div>

                {/* Chained Teaching Flow & Interactive Games Action Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChainInitialTab('prep');
                      setChainOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-4 py-3 font-black hover:bg-[#102A43] shadow-sm"
                  >
                    <Layers className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                    <span>سلسلة الحصة والعلاج والخط الزمني والتحديث الذكي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] text-[#0A192F] px-4 py-3 font-black hover:brightness-105 shadow-sm"
                  >
                    <Gamepad2 className="w-4 h-4 shrink-0" />
                    <span>ألعاب المراجعة التفاعلية (توصيل / أكمل / سرعة)</span>
                  </button>
                </div>

                {/* All Direct Complete Exports Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {result.blueprint && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPdfModalEdition('full')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2.5 font-black hover:bg-emerald-700 shadow-sm"
                      >
                        <FileDown className="w-4 h-4 shrink-0" />
                        <span>PDF كامل — نسخة المعلم ({result.posterPagesCount} ص)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfModalEdition('student_practice')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 text-white px-3.5 py-2.5 font-black hover:bg-amber-700 shadow-sm"
                      >
                        <FileDown className="w-4 h-4 shrink-0" />
                        <span>PDF مفرّغ — نسخة الطالب ({result.posterPagesCount} ص)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfModalEdition('pocket_revision')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-700 text-white px-3.5 py-2.5 font-black hover:bg-purple-800 shadow-sm"
                      >
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>PDF مراجعة ليلة الامتحان</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={exportingDocx !== null}
                    onClick={() => void handleExportDocx('full')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C]/60 px-3.5 py-2.5 font-black hover:bg-[#102A43] disabled:opacity-50"
                  >
                    {exportingDocx === 'full' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4 shrink-0" />}
                    <span>Word قابل للتعديل (المعلم)</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingDocx !== null}
                    onClick={() => void handleExportDocx('student')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0A192F]/30 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    {exportingDocx === 'student' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4 shrink-0 text-[#C89B3C]" />}
                    <span>Word مفرّغ (نسخة الطالب)</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingDocx !== null}
                    onClick={() => void handleExportDocx('pocket')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-200 px-3.5 py-2.5 font-bold hover:bg-purple-100 dark:hover:bg-purple-950/50 disabled:opacity-50"
                  >
                    {exportingDocx === 'pocket' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4 shrink-0 text-purple-600" />}
                    <span>Word مراجعة ليلة الامتحان</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingPptx}
                    onClick={() => void handleExportPptx()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3.5 py-2.5 font-black hover:brightness-105 disabled:opacity-50"
                  >
                    {exportingPptx ? <Loader2 className="w-4 h-4 animate-spin" /> : <Presentation className="w-4 h-4 shrink-0" />}
                    <span>عرض PowerPoint (.pptx)</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCardsPdf}
                    onClick={() => void handleExportFlashcardsPdf()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-[#0A192F] dark:text-[#FDE68A] px-3.5 py-2.5 font-black hover:bg-amber-100 dark:hover:bg-amber-950/50 disabled:opacity-50"
                  >
                    {exportingCardsPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scissors className="w-4 h-4 shrink-0 text-[#C89B3C]" />}
                    <span>PDF بطاقات للقصّ والطباعة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyWhatsapp()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-3.5 py-2.5 font-black hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>نسخ رسالة واتساب للطلاب</span>
                  </button>
                </div>

                {/* Chapter-by-Chapter Audio Player */}
                {audioChapters.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Volume2 className="w-4 h-4 text-[#C89B3C] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-black text-slate-800 dark:text-slate-100 truncate">
                          ملخص صوتي مقسّم ({audioChapterIdx + 1}/{audioChapters.length}): {audioChapters[audioChapterIdx]?.title}
                        </p>
                        <p className="text-[11px] text-slate-500">يقرأ كامل الدرس فصلاً بفصل بدون انقطاع</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={audioChapterIdx <= 0}
                        onClick={() => speakChapter(Math.max(0, audioChapterIdx - 1))}
                        className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                        aria-label="الجزء السابق"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={togglePlayAudio}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-3 py-1.5 font-black"
                      >
                        {isSpeaking ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isSpeaking ? 'إيقاف' : 'استماع'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={audioChapterIdx >= audioChapters.length - 1}
                        onClick={() => speakChapter(Math.min(audioChapters.length - 1, audioChapterIdx + 1))}
                        className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                        aria-label="الجزء التالي"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Append Continuation Page WITHOUT regenerating */}
                {result.blueprint && (
                  <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/15 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-[#0A192F] dark:text-[#FDE68A] inline-flex items-center gap-1.5">
                        <Plus className="w-4 h-4 text-[#C89B3C]" />
                        <span>إضافة صفحة تكملة للمذكرة (بدون إعادة توليد الصفحات السابقة)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAppendOpen((v) => !v)}
                        className="text-[11px] font-bold text-[#C89B3C] hover:underline"
                      >
                        {appendOpen ? 'إخفاء' : 'إضافة فقرة / صفحة'}
                      </button>
                    </div>
                    {appendOpen && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={appendTitle}
                          onChange={(e) => setAppendTitle(e.target.value)}
                          placeholder="عنوان صفحة التكملة (اختياري)..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold"
                        />
                        <textarea
                          rows={3}
                          value={appendText}
                          onChange={(e) => setAppendText(e.target.value)}
                          placeholder="الصق أي فقرة أو ملاحظة أو أسئلة ناقصة لإلحاقها مباشرة كصفحة جديدة في آخر المذكرة..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 leading-relaxed"
                        />
                        <button
                          type="button"
                          disabled={appendingBusy || appendText.trim().length < 10}
                          onClick={() => void handleAppendContinuationPage()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 font-black disabled:opacity-50"
                        >
                          {appendingBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>إلحاق الصفحة وتحديث المذكرة الآن</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    تحويل درس / ملفات أخرى
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenInfographics();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 font-black"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>فتح استوديو الإنفوجرافيك</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenExams();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3.5 py-2 font-black"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>مراجعة ونشر الامتحان</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Reusable Conversion Presets Bar */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                      <Bookmark className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>قوالب التحويل المفضلة:</span>
                    </span>
                    {presets.length === 0 ? (
                      <span className="text-[11px] text-slate-400">لا توجد قوالب محفوظة بعد</span>
                    ) : (
                      presets.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold"
                        >
                          <button type="button" onClick={() => handleApplyPreset(p)} className="hover:text-[#C89B3C]">
                            {p.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(p.id)}
                            className="text-slate-400 hover:text-rose-500"
                            aria-label="حذف القالب"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                  {savingPresetOpen ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        placeholder="اسم القالب..."
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] w-36"
                      />
                      <button
                        type="button"
                        onClick={handleSavePreset}
                        className="rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1 text-[11px] font-bold"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setSavingPresetOpen(false)}
                        className="text-[11px] text-slate-500"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSavingPresetOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 px-2.5 py-1 text-[11px] font-bold text-[#0A192F] dark:text-[#FDE68A] hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>حفظ الإعدادات الحالية كقالب</span>
                    </button>
                  )}
                </div>

                {/* Metadata & Curriculum Link Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">عنوان الدرس أو المذكرة</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="تلقائي من الملف أو أول عنوان..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">المرحلة</label>
                    <select
                      value={stage}
                      onChange={(e) => handleStageChange(e.target.value as StageType)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الصف الدراسي</label>
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
                    >
                      {gradeOptions.map((gr) => (
                        <option key={gr} value={gr}>{gr}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">المادة</label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
                    >
                      {Array.from(new Set([...(settings?.subjects || []), ...SUBJECTS])).map((sub) => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الوحدة (ربط بخطة المنهج — اختياري)</label>
                    <input
                      type="text"
                      value={unitName}
                      onChange={(e) => setUnitName(e.target.value)}
                      placeholder="مثال: الوحدة الأولى"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">الدرس (اختياري)</label>
                    <input
                      type="text"
                      value={lessonName}
                      onChange={(e) => setLessonName(e.target.value)}
                      placeholder="مثال: الموقع الجغرافي"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                    />
                  </div>
                </div>

                {/* Multi-file / Multi-image Upload & Merge */}
                <div className="rounded-xl border border-dashed border-[#C89B3C]/70 bg-amber-50/45 dark:bg-amber-950/15 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Upload className="w-4 h-4 text-[#C89B3C] shrink-0" />
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-100">
                          ارفع ملفاً واحداً أو عدة ملفات وصور معاً (PDF / Word / PowerPoint / صور / TXT)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          تُقرأ جميع الصفحات بالكامل وتُدمج بالترتيب في مذكرة واحدة متصلة بفهرس موحّد
                        </p>
                      </div>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => void handleFilesUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={extractingFile || busy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-3.5 py-2 font-black hover:bg-[#102A43] disabled:opacity-50 whitespace-nowrap"
                    >
                      {extractingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>{extractingFile ? 'جاري الاستخراج...' : 'رفع ملفات / صور'}</span>
                    </button>
                  </div>

                  {uploadedFiles.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {uploadedFiles.map((f, idx) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#0A192F] text-[#FDE68A] font-black text-[10px] flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            <span className="font-bold truncate">{f.name}</span>
                            <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                              ({f.charCount.toLocaleString('en-US')} حرف)
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button type="button" disabled={idx === 0} onClick={() => moveFile(idx, -1)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30" aria-label="لأعلى">
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" disabled={idx === uploadedFiles.length - 1} onClick={() => moveFile(idx, 1)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30" aria-label="لأسفل">
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => removeFile(f.id)} className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30" aria-label="حذف">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Manual Textarea */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-slate-600 dark:text-slate-300">
                      {uploadedFiles.length > 0 ? 'نص إضافي اختياري يُدمج بعد الملفات:' : 'أو الصق نص الدرس / المذكرة بالكامل هنا:'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCleanText}
                        disabled={!manualText.trim() && uploadedFiles.length === 0}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 text-[11px] font-black text-[#0A192F] dark:text-[#FDE68A] hover:bg-amber-100 dark:hover:bg-amber-950/50 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C89B3C]" />
                        <span>نظّف ورتّب النص</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleDictation}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap transition-colors ${
                          dictating
                            ? 'bg-rose-600 text-white animate-pulse'
                            : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#C89B3C]'
                        }`}
                      >
                        {dictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#C89B3C]" />}
                        <span>{dictating ? 'إيقاف التسجيل' : 'إملاء صوتي'}</span>
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={6}
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="الصق النص الكامل من أول سطر لآخر سطر أو اضغط «إملاء صوتي» وأملِ الدرس بصوتك — كل المحتوى سيُحفظ ويُحوّل بدون قص أو اختصار..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm leading-relaxed focus:border-[#C89B3C] outline-none"
                  />
                </div>

                {/* Pre-generation Outline & Completeness Preview */}
                {outline.wordCount > 0 && (
                  <div className="rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/20 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-sky-900 dark:text-sky-200 inline-flex items-center gap-1.5">
                        <ListChecks className="w-4 h-4 shrink-0" />
                        <span>معاينة الفهرس والتأكد من قراءة كامل الملف قبل البدء</span>
                      </span>
                      <span className="text-[11px] font-bold text-sky-800 dark:text-sky-300 tabular-nums">
                        {outline.wordCount.toLocaleString('en-US')} كلمة · ~{outline.estimatedPages} ص · {outline.headings.length} عنوان · {outline.questionCount} سؤال · {outline.datesCount} رقم/تاريخ
                      </span>
                    </div>
                    {outline.headings.length > 0 && (
                      <div className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                        <strong>العناوين المكتشفة: </strong>
                        {outline.headings.join('  •  ')}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-sky-200/70 dark:border-sky-900 px-2.5 py-1.5">
                        <strong className="text-emerald-700 dark:text-emerald-400 block">بداية النص:</strong>
                        <span className="line-clamp-1">{outline.openingSnippet}</span>
                      </div>
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-sky-200/70 dark:border-sky-900 px-2.5 py-1.5">
                        <strong className="text-amber-700 dark:text-amber-400 block">آخر النص (تأكد أنه النهاية الصحيحة):</strong>
                        <span className="line-clamp-1">{outline.closingSnippet}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Output Selection Checkboxes */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2">
                  <p className="font-black text-slate-800 dark:text-slate-100">اختر المخرجات المطلوبة من هذا النص:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] font-bold">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={optInfographic} onChange={(e) => setOptInfographic(e.target.checked)} className="rounded text-[#C89B3C]" />
                      <span>مذكرة إنفوجرافيك وPDF كاملة</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={optEssayAppendix} onChange={(e) => setOptEssayAppendix(e.target.checked)} className="rounded text-[#C89B3C]" />
                      <span>ملحق أسئلة مقالية وتعليل</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={optAutoExam} onChange={(e) => setOptAutoExam(e.target.checked)} className="rounded text-[#C89B3C]" />
                      <span>امتحان + نموذج إجابة + بنك</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={optFlashcards} onChange={(e) => setOptFlashcards(e.target.checked)} className="rounded text-[#C89B3C]" />
                      <span>بطاقات مراجعة سريعة</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-200/70 dark:border-slate-800 text-[11px]">
                    <label className="inline-flex items-center gap-1.5 font-bold">
                      <span>مستوى الدرس:</span>
                      <select
                        value={levelMode}
                        onChange={(e) => setLevelMode(e.target.value as LessonLevelMode)}
                        className="rounded-lg border border-[#C89B3C]/60 bg-white dark:bg-slate-900 px-2 py-1 font-bold text-[#0A192F] dark:text-[#FDE68A]"
                      >
                        <option value="standard">مطابق للكتاب (قياسي)</option>
                        <option value="simplified">مبسّط جدًا (شرح سهل وأسئلة أسهل)</option>
                        <option value="advanced">متعمّق للمتفوقين (تريكات وتفكير عليا)</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold">
                      <span>أسلوب العرض:</span>
                      <select
                        value={density}
                        onChange={(e) => setDensity(e.target.value as 'balanced' | 'dense' | 'detailed')}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                      >
                        <option value="detailed">مفصّل ومبسّط (للشرح)</option>
                        <option value="balanced">متوازن</option>
                        <option value="dense">مضغوط (أوراق أقل)</option>
                      </select>
                    </label>
                    {optAutoExam && (
                      <label className="inline-flex items-center gap-1.5 font-bold">
                        <span>عدد أسئلة الامتحان:</span>
                        <select
                          value={String(examCountMode)}
                          onChange={(e) => {
                            const v = e.target.value;
                            setExamCountMode(v === 'auto' ? 'auto' : (Number(v) as 10 | 15 | 20 | 25));
                          }}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                        >
                          <option value="auto">تلقائي حسب حجم النص</option>
                          <option value="10">10 أسئلة</option>
                          <option value="15">15 سؤالاً</option>
                          <option value="20">20 سؤالاً</option>
                          <option value="25">25 سؤالاً</option>
                        </select>
                      </label>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    بالإضافة إلى: PDF مراجعة ليلة الامتحان + Word (معلم / طالب / مراجعة) + عرض PowerPoint + PDF بطاقات للقصّ + ملخص صوتي + رسالة واتساب.
                  </p>
                </div>

                {progressNote && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-[#C89B3C]/60 px-3.5 py-2.5 flex items-center gap-2 font-bold text-[#0A192F] dark:text-[#FDE68A]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#C89B3C] shrink-0" />
                    <span>{progressNote}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareStudents}
                      onChange={(e) => setShareStudents(e.target.checked)}
                      className="rounded border-slate-300 text-[#C89B3C]"
                    />
                    <span>نشر تلقائي للطلاب بعد الإنشاء</span>
                  </label>

                  <button
                    type="button"
                    disabled={busy || extractingFile || mergedText.length < 25}
                    onClick={() => void handleGenerateAll()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] text-[#0A192F] px-5 py-2.5 text-xs font-black hover:brightness-105 disabled:opacity-50 whitespace-nowrap shadow-sm"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    <span>{busy ? 'جاري بناء الحزمة الكاملة...' : 'تحويل الكل الآن (كامل بدون اختصار)'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Instant Complete Multi-Page PDF Booklet Modal (Teacher Full OR Student Blank Edition) */}
      {result?.blueprint && pdfModalEdition && (
        <PosterPdfBookletModal
          open={true}
          onClose={() => setPdfModalEdition(null)}
          availableDecks={[]}
          singleBlueprint={result.blueprint}
          defaultWatermark={`${settings?.teacherName || 'MR. Ahmed Aboo'}${settings?.phones?.[0] ? ` · ${settings.phones[0]}` : ''}`}
          defaultEdition={pdfModalEdition}
          defaultShowQrCode={true}
          notify={notify}
        />
      )}

      {/* Chained Teaching Flow, Timeline, Remedial & Smart Diff Drawer */}
      {result && chainOpen && (
        <LessonChainStudioDrawer
          open={true}
          initialTab={chainInitialTab}
          onClose={() => setChainOpen(false)}
          title={result.title}
          stage={result.stage || stage}
          grade={result.grade || grade || 'الكل'}
          subject={result.subject || subject}
          unit={result.unit || undefined}
          lesson={result.lesson || undefined}
          teacherName={settings?.teacherName || 'MR. Ahmed Aboo'}
          rawText={result.sourceText}
          blueprint={result.blueprint}
          essayAppendix={result.essayAppendix}
          examQuestions={result.examQuestions}
          onAppendPosterPage={handleAppendCustomPosterPage}
          notify={notify}
        />
      )}

      {/* Interactive Review Games Modal */}
      {result && gameOpen && (
        <LessonReviewGameModal
          open={true}
          onClose={() => setGameOpen(false)}
          title={result.title}
          essayAppendix={result.essayAppendix}
          quickCards={result.quickCards}
          rawText={result.sourceText}
        />
      )}
    </>
  );
};
