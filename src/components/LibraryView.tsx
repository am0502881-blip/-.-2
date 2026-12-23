import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  BookOpen,
  Bot,
  Camera,
  Download,
  Edit3,
  Eye,
  FileImage,
  FileText,
  Folder,
  Image as ImageIcon,
  LayoutGrid,
  Plus,
  RefreshCw,
  RotateCw,
  ScanText,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import {
  type ActiveOcrController,
  type OcrLanguage,
  preprocessHandwrittenImage,
  recognizeHandwrittenNotesBatch,
} from '../lib/ocrService';
import type {
  DeletedRecordEntry,
  DiplomaCourse,
  DiplomaDepartment,
  DiplomaSource,
  Group,
  LibraryItem,
  PlatformSettings,
  StageType,
} from '../types';
import type { PosterDeckBlueprint, PosterLaunchPrefill, PublishedPosterDeck } from '../types/poster';
import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  LIBRARY_CONTENT_TYPES,
  STAGES,
  SUBJECTS,
  SYSTEMS,
} from '../types';
import {
  approveCurriculumEntry,
  deleteLibraryItemById,
  isStarterPlaceholderId,
  loadDeletedRecordsAsOwner,
  makeId,
  permanentlyDeleteTrashRecordAsOwner,
  purgeStarterPlaceholderRecords,
  restoreDeletedRecordAsOwner,
  saveCurriculumEntry,
  saveLibraryItem,
  savePublishedPosterDeck,
  saveQuestionBankItem,
} from '../services/platformService';
import {
  CURRICULUM_EDUCATION_SYSTEMS,
  CURRICULUM_STAGES_TREE,
  CURRICULUM_SUBJECTS_CATALOG,
  CURRICULUM_TERMS,
  DEFAULT_ACADEMIC_YEARS,
  type CurriculumEntry,
} from '../types/curriculum';
import type { DesignCatalogTemplate } from '../types/designCatalog';
import type { NavSection } from './DashboardView';
import { ConfirmModal } from './TeacherBrand';
import { GoogleAiAuditPanel } from './GoogleAIAssistantBar';
import { SmartLibraryIngestionModal } from './SmartLibraryIngestionModal';
import {
  LegacyLibraryScannerPanel,
  SmartAutoClassifyModal,
  SmartHierarchyExplorer,
  UnifiedCrossLibrarySearch,
} from './SmartLibraryEnhancements';
import type {
  ClassificationPreference,
  CurriculumNotebook,
  GeneratedContentProduct,
} from '../types/productionCenter';
import type { Exam, QuestionBankItem } from '../types';

interface NoteImagePage {
  id: string;
  file: File;
  originalUrl: string;
  enhancedUrl: string;
  rotationDegrees: number;
  confidence: number | null;
  extractedText: string;
}

interface LibraryViewProps {
  items: LibraryItem[];
  groups?: Group[];
  subjects?: string[];
  customFolders?: string[];
  settings?: PlatformSettings;
  curriculumEntries?: CurriculumEntry[];
  curriculumNotebooks?: CurriculumNotebook[];
  generatedProducts?: GeneratedContentProduct[];
  classificationPreferences?: ClassificationPreference[];
  questionBank?: QuestionBankItem[];
  exams?: Exam[];
  designCatalog?: DesignCatalogTemplate[];
  publishedPosterDecks?: PublishedPosterDeck[];
  diplomaSources?: DiplomaSource[];
  diplomaDepartments?: DiplomaDepartment[];
  diplomaCourses?: DiplomaCourse[];
  isOwner?: boolean;
  initialAddOpen?: boolean;
  subAction?: string;
  subActionNonce?: number;
  onRefresh: () => Promise<void>;
  onPatchLibraryAndCurriculum?: (patch: {
    libraryItems?: LibraryItem[];
    curriculumEntries?: CurriculumEntry[];
    settings?: PlatformSettings;
  }) => void;
  onNavigateToSection?: (section: NavSection, subAction?: string) => void;
  onOpenProductionCenter?: (prefill?: { stage?: string; grade?: string; subject?: string; system?: string }) => void;
  onOpenPosterDeckInStudio?: (deck: PublishedPosterDeck) => void;
  onCreateExamFromItem: (item: LibraryItem) => void;
  onCreateExamFromItems?: (items: LibraryItem[]) => void;
  onOpenItemInPosterStudio?: (item: LibraryItem) => void;
  onOpenPosterPrefillInStudio?: (prefill: PosterLaunchPrefill) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const LIBRARY_TRASH_KEY = 'mr_aboo_library_trash_v1';

interface TrashedLibraryEntry {
  item: LibraryItem;
  deletedAt: string;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  items,
  groups = [],
  subjects,
  customFolders = [],
  settings,
  curriculumEntries = [],
  curriculumNotebooks = [],
  generatedProducts = [],
  classificationPreferences = [],
  questionBank = [],
  exams = [],
  designCatalog: _designCatalog = [],
  publishedPosterDecks = [],
  diplomaSources = [],
  diplomaDepartments = [],
  diplomaCourses = [],
  isOwner = false,
  initialAddOpen = false,
  subAction,
  subActionNonce,
  onRefresh,
  onPatchLibraryAndCurriculum,
  onNavigateToSection,
  onOpenProductionCenter,
  onOpenPosterDeckInStudio,
  onCreateExamFromItem,
  onCreateExamFromItems,
  onOpenItemInPosterStudio,
  onOpenPosterPrefillInStudio,
  notify,
}) => {
  const subjectOptions = subjects && subjects.length > 0 ? subjects : SUBJECTS;
  const [unifiedScope, setUnifiedScope] = useState<
    'library' | 'hierarchy' | 'unified_search' | 'legacy_audit' | 'curriculum' | 'posters' | 'diploma'
  >('library');
  const [librarySection, setLibrarySection] = useState<'all' | 'sources' | 'created' | 'summaries' | 'trash'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'atomic'>('grid');
  const [autoMergeModalOpen, setAutoMergeModalOpen] = useState(false);
  const [smartIngestOpen, setSmartIngestOpen] = useState(
    Boolean(initialAddOpen && subAction !== 'upload')
  );
  const [smartIngestMode, setSmartIngestMode] = useState<'paste_only' | 'chat_atoms'>('paste_only');
  const [autoFillOpen, setAutoFillOpen] = useState(false);
  const [autoFillSystem, setAutoFillSystem] = useState<string>('التعليم العام');
  const [autoFillStage, setAutoFillStage] = useState<string>('المرحلة الإعدادية');
  const [autoFillGrade, setAutoFillGrade] = useState<string>('الصف الثاني الإعدادي');
  const [autoFillTerm, setAutoFillTerm] = useState<string>('الترم الأول');
  const [autoFillSubject, setAutoFillSubject] = useState<string>('الدراسات الاجتماعية');
  const [autoFillYear, setAutoFillYear] = useState<string>(
    settings?.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]
  );
  const [autoFillCount, setAutoFillCount] = useState<number>(4);
  const [autoFillFocus, setAutoFillFocus] = useState<string>('');
  const [autoFillBusy, setAutoFillBusy] = useState(false);
  const [starterBusy, setStarterBusy] = useState(false);
  const [oneClickPackId, setOneClickPackId] = useState<string | null>(null);
  const [trashItems, setTrashItems] = useState<TrashedLibraryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LIBRARY_TRASH_KEY);
      return raw ? (JSON.parse(raw) as TrashedLibraryEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [cloudTrashRecords, setCloudTrashRecords] = useState<DeletedRecordEntry[]>([]);
  const [cloudTrashLoading, setCloudTrashLoading] = useState(false);
  const [auditingCurriculumId, setAuditingCurriculumId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterFolder, setFilterFolder] = useState('');

  const [modalOpen, setModalOpen] = useState(Boolean(initialAddOpen && subAction === 'upload'));
  const [editingItem, setEditingItem] = useState<LibraryItem | null>(null);
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryItem | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<{
    existing: LibraryItem;
    pending: LibraryItem;
  } | null>(null);

  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<StageType>('المرحلة الإعدادية');
  const [grade, setGrade] = useState(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
  const [system, setSystem] = useState<string>('التربية والتعليم');
  const [subject, setSubject] = useState<string>('اللغة العربية');
  const [unit, setUnit] = useState('');
  const [lesson, setLesson] = useState('');
  const [contentType, setContentType] = useState<string>('شرح');
  const [folder, setFolder] = useState('المناهج الأساسية');
  const [description, setDescription] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [extractingQuestions, setExtractingQuestions] = useState(false);
  const [fileName, setFileName] = useState('');
  const [fileMime, setFileMime] = useState('');
  const [sharedWithStudents, setSharedWithStudents] = useState(false);
  const [targetGroupIds, setTargetGroupIds] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState(
    settings?.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]
  );
  const [curriculumId, setCurriculumId] = useState('');
  const [curriculumVersionId, setCurriculumVersionId] = useState<number | undefined>(undefined);
  const [curriculumSourceIds, setCurriculumSourceIds] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Tesseract.js Handwritten Note OCR state
  const [notePages, setNotePages] = useState<NoteImagePage[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [ocrLang, setOcrLang] = useState<OcrLanguage>('ara');
  const [enhanceHandwriting, setEnhanceHandwriting] = useState(true);
  const [showEnhancedPreview, setShowEnhancedPreview] = useState(true);
  const [ocrInsertMode, setOcrInsertMode] = useState<'replace' | 'append'>('replace');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrStatusText, setOcrStatusText] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [handwritingStudioFocused, setHandwritingStudioFocused] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechRate, setSpeechRate] = useState<1 | 1.25>(1);

  const toggleSpeakText = (id: string, text: string) => {
    if (!('speechSynthesis' in window)) {
      notify('info', 'المتصفح الحالي لا يدعم القراءة الصوتية المباشرة.');
      return;
    }
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text.slice(0, 2500));
    utt.lang = 'ar-EG';
    utt.rate = speechRate;
    utt.onend = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utt);
  };

  const activeOcrRef = useRef<ActiveOcrController | null>(null);
  const notePagesRef = useRef<NoteImagePage[]>([]);
  const handwrittenInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    notePagesRef.current = notePages;
  }, [notePages]);

  useEffect(() => {
    return () => {
      void activeOcrRef.current?.cancel();
      notePagesRef.current.forEach((p) => URL.revokeObjectURL(p.originalUrl));
    };
  }, []);

  const clearNotePages = () => {
    notePagesRef.current.forEach((p) => URL.revokeObjectURL(p.originalUrl));
    setNotePages([]);
    setActivePageIndex(0);
    setOcrProgress(0);
    setOcrStatusText('');
  };

  const closeModal = () => {
    if (ocrRunning) {
      void activeOcrRef.current?.cancel();
      setOcrRunning(false);
    }
    clearNotePages();
    setHandwritingStudioFocused(false);
    setModalOpen(false);
  };

  const folders = useMemo(
    () =>
      Array.from(
        new Set([
          'المناهج الأساسية',
          'مذكرات وكتب التربوي',
          ...(customFolders || []),
          ...items.map((i) => i.folder || 'عام'),
        ])
      ),
    [items, customFolders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (librarySection === 'sources') {
        const isDoc = Boolean(item.fileName) || item.contentType === 'مصدر رسمي' || item.contentType === 'كتاب خارجي';
        if (!isDoc && item.contentType === 'مذكرة') return false;
      } else if (librarySection === 'created') {
        const isCreated = !item.fileName || item.contentType === 'مذكرة' || item.contentType === 'مراجعة' || item.contentType === 'واجب';
        if (!isCreated) return false;
      } else if (librarySection === 'summaries') {
        if (item.contentType !== 'ملخص' && item.contentType !== 'مذكرة' && item.contentType !== 'مراجعة') {
          return false;
        }
      }
      if (filterGrade && item.grade !== filterGrade) return false;
      if (filterSubject && item.subject !== filterSubject) return false;
      if (filterType && item.contentType !== filterType) return false;
      if (filterFolder && (item.folder || 'عام') !== filterFolder) return false;
      if (q) {
        const hay = `${item.title} ${item.unit || ''} ${item.lesson || ''} ${item.grade} ${
          item.subject
        } ${item.contentType} ${item.description || ''} ${item.extractedText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, librarySection, search, filterGrade, filterSubject, filterType, filterFolder]);

  const openNew = (focusHandwriting = false) => {
    clearNotePages();
    setEditingItem(null);
    setTitle('');
    setStage('المرحلة الإعدادية');
    setGrade(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
    setSystem('التربية والتعليم');
    setSubject('اللغة العربية');
    setUnit('');
    setLesson('');
    setContentType(focusHandwriting ? 'ملخص' : 'شرح');
    setFolder(focusHandwriting ? 'مذكرات مكتوبة يدوياً' : 'المناهج الأساسية');
    setDescription('');
    setExtractedText('');
    setFileName('');
    setFileMime('');
    setSharedWithStudents(false);
    setTargetGroupIds([]);
    setAcademicYear(settings?.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]);
    setCurriculumId('');
    setCurriculumVersionId(undefined);
    setCurriculumSourceIds([]);
    setHandwritingStudioFocused(focusHandwriting);
    setModalOpen(true);
  };

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_TRASH_KEY, JSON.stringify(trashItems));
    } catch {
      // ignore storage quota errors
    }
  }, [trashItems]);

  const refreshCloudTrash = async () => {
    if (!isOwner) return;
    setCloudTrashLoading(true);
    try {
      const records = await loadDeletedRecordsAsOwner();
      setCloudTrashRecords(records);
    } catch {
      // ignore offline read errors
    } finally {
      setCloudTrashLoading(false);
    }
  };

  useEffect(() => {
    if (isOwner && librarySection === 'trash') {
      void refreshCloudTrash();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, librarySection]);

  useEffect(() => {
    if (!subAction) return;
    setUnifiedScope('library');
    if (subAction === 'all') {
      setLibrarySection('all');
      setFilterType('');
    } else if (subAction === 'sources') {
      setLibrarySection('sources');
      setFilterType('');
    } else if (subAction === 'created') {
      setLibrarySection('created');
      setFilterType('');
    } else if (subAction === 'summaries') {
      setLibrarySection('summaries');
      setFilterType('');
    } else if (subAction === 'trash') {
      setLibrarySection('trash');
    } else if (subAction === 'add') {
      setLibrarySection('all');
      setModalOpen(false);
      setSmartIngestMode('paste_only');
      setSmartIngestOpen(true);
    } else if (subAction === 'upload') {
      setLibrarySection('sources');
      setSmartIngestOpen(false);
      openNew(false);
    } else if (subAction === 'create_summary') {
      setLibrarySection('summaries');
      setSmartIngestOpen(false);
      openNew(true);
    } else if (subAction === 'smart_ingest') {
      setLibrarySection('all');
      setModalOpen(false);
      setSmartIngestMode('chat_atoms');
      setSmartIngestOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subAction, subActionNonce]);

  const openEdit = (item: LibraryItem) => {
    clearNotePages();
    setEditingItem(item);
    setTitle(item.title);
    setStage((item.stage as StageType) || 'المرحلة الإعدادية');
    setGrade(item.grade);
    setSystem(item.system);
    setSubject(item.subject);
    setUnit(item.unit || '');
    setLesson(item.lesson || '');
    setContentType(item.contentType);
    setFolder(item.folder || 'المناهج الأساسية');
    setDescription(item.description || '');
    setExtractedText(item.extractedText);
    setFileName(item.fileName || '');
    setFileMime(item.fileMime || '');
    setSharedWithStudents(Boolean(item.sharedWithStudents));
    setTargetGroupIds(item.targetGroupIds || []);
    setAcademicYear(item.academicYear || settings?.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]);
    setCurriculumId(item.curriculumId || '');
    setCurriculumVersionId(item.curriculumVersionId);
    setCurriculumSourceIds(item.curriculumSourceIds || []);
    setHandwritingStudioFocused(false);
    setModalOpen(true);
  };

  const runTesseractOnPages = async (
    targetPages: NoteImagePage[],
    mode: 'replace' | 'append',
    isSinglePageRerun = false
  ) => {
    if (targetPages.length === 0) return;
    setOcrRunning(true);
    setOcrProgress(4);
    setOcrStatusText('جاري تشغيل محرك Tesseract...');

    try {
      const results = await recognizeHandwrittenNotesBatch(
        targetPages.map((p) => ({
          id: p.id,
          file: p.file,
          rotationDegrees: p.rotationDegrees,
          enhanceHandwriting,
        })),
        ocrLang,
        (u) => {
          setOcrProgress(u.progress);
          setOcrStatusText(
            u.totalPages > 1
              ? `${u.statusText} (صفحة ${u.pageIndex + 1} من ${u.totalPages})`
              : u.statusText
          );
        },
        (controller) => {
          activeOcrRef.current = controller;
        }
      );

      const resultMap = new Map(results.map((r) => [r.id, r]));

      setNotePages((prev) =>
        prev.map((p) => {
          const match = resultMap.get(p.id);
          if (!match) return p;
          return {
            ...p,
            enhancedUrl: match.previewDataUrl || p.enhancedUrl,
            confidence: match.confidence,
            extractedText: match.text,
          };
        })
      );

      const combinedNewText = results
        .map((r, idx) => {
          if (!r.text) return '';
          return results.length > 1 ? `--- صفحة ${idx + 1} ---\n${r.text}` : r.text;
        })
        .filter(Boolean)
        .join('\n\n');

      if (!combinedNewText) {
        notify(
          'info',
          'لم يعثر محرك Tesseract على نص واضح في الصورة. جرّب تدوير الصورة أو استخدام التدقيق بالذكاء الاصطناعي.'
        );
        return;
      }

      if (isSinglePageRerun) {
        setExtractedText((prev) => {
          const updatedPages = notePagesRef.current.map((p) => {
            const m = resultMap.get(p.id);
            return m ? m.text : p.extractedText;
          });
          if (updatedPages.length > 1) {
            return updatedPages
              .map((txt, idx) => (txt ? `--- صفحة ${idx + 1} ---\n${txt}` : ''))
              .filter(Boolean)
              .join('\n\n');
          }
          return prev.trim() && mode === 'append' ? `${prev.trim()}\n\n${combinedNewText}` : combinedNewText;
        });
      } else {
        setExtractedText((prev) => {
          if (mode === 'append' && prev.trim()) {
            return `${prev.trim()}\n\n${combinedNewText}`;
          }
          return combinedNewText;
        });
      }

      const avgConf = Math.round(
        results.reduce((acc, r) => acc + r.confidence, 0) / Math.max(1, results.length)
      );
      notify(
        'success',
        `تم تحويل ${results.length === 1 ? 'المذكرة' : `${results.length} صفحات`} عبر Tesseract.js (متوسط الثقة ${avgConf}%). يمكنك مراجعة النص وتعديله قبل الحفظ.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'OCR_CANCELLED') {
        notify('info', 'تم إيقاف عملية القراءة الضوئية.');
      } else {
        notify(
          'error',
          'تعذر تحميل حزمة Tesseract أو قراءة الصورة. تأكد من الاتصال بالإنترنت في أول تشغيل أو جرّب التحليل عبر الخادم.'
        );
      }
    } finally {
      activeOcrRef.current = null;
      setOcrRunning(false);
    }
  };

  const handleHandwrittenImagesSelected = async (
    filesList: FileList | null,
    appendPages = false
  ) => {
    if (!filesList || filesList.length === 0) return;
    const imageFiles = Array.from(filesList).filter((f) =>
      f.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      notify('error', 'يرجى اختيار ملفات صور صالحة (PNG / JPG / WEBP).');
      return;
    }

    const newPages: NoteImagePage[] = imageFiles.map((file) => {
      const url = URL.createObjectURL(file);
      return {
        id: makeId('ocrpage'),
        file,
        originalUrl: url,
        enhancedUrl: url,
        rotationDegrees: 0,
        confidence: null,
        extractedText: '',
      };
    });

    if (!appendPages) {
      clearNotePages();
    }

    setHandwritingStudioFocused(true);
    setFileName(
      imageFiles.length === 1
        ? imageFiles[0].name
        : `${imageFiles.length} صفحات مذكرة (${imageFiles[0].name})`
    );
    setFileMime(imageFiles[0].type || 'image/jpeg');
    if (!title.trim()) {
      setTitle(imageFiles[0].name.replace(/\.[^/.]+$/, ''));
    }

    const startIndex = appendPages ? notePagesRef.current.length : 0;
    setNotePages((prev) => (appendPages ? [...prev, ...newPages] : newPages));
    setActivePageIndex(startIndex);

    await runTesseractOnPages(newPages, appendPages ? 'append' : ocrInsertMode, false);
  };

  const handleDocumentOrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const firstFile = files[0];
    const isImage =
      firstFile.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(firstFile.name);

    if (isImage) {
      await handleHandwrittenImagesSelected(files, notePages.length > 0);
      e.target.value = '';
      return;
    }

    if (firstFile.size > 50 * 1024 * 1024) {
      notify('error', 'حجم الملف يتجاوز الحد المسموح (50 ميجابايت).');
      e.target.value = '';
      return;
    }

    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append('file', firstFile);
      const headers = await getAuthHeader();
      const resp = await fetch('/api/library/extract', {
        method: 'POST',
        headers,
        body: formData,
      });
      const rawBody = await resp.text();
      let data: {
        extractedText?: string;
        extractionMethod?: string;
        warning?: string;
        error?: string;
        fileName?: string;
        fileMime?: string;
      } = {};
      try {
        data = JSON.parse(rawBody) as typeof data;
      } catch {
        data = { error: !resp.ok ? `تعذر قراءة الملف (HTTP ${resp.status}).` : undefined };
      }
      if (!resp.ok) {
        notify('error', data.error || 'تعذر قراءة الملف.');
        return;
      }
      setFileName(data.fileName || firstFile.name);
      setFileMime(
        data.fileMime ||
          firstFile.type ||
          (firstFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '')
      );
      if (!title.trim()) {
        setTitle(firstFile.name.replace(/\.[^/.]+$/, ''));
      }
      if (data.extractedText) {
        setExtractedText(data.extractedText);
        notify(
          'success',
          data.extractionMethod === 'ocr'
            ? 'تم استخراج النص من مستند الـ PDF الممسوح بنجاح.'
            : 'تم استخراج نص الملف بنجاح.'
        );
      } else if (data.warning) {
        notify('info', data.warning);
      }
    } catch {
      notify('error', 'فشل الاتصال بالخادم لاستخراج نص الملف.');
    } finally {
      e.target.value = '';
      setExtracting(false);
    }
  };

  const handleServerAiFallbackForActivePage = async () => {
    const activePage = notePages[activePageIndex];
    if (!activePage) return;
    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append('file', activePage.file);
      const headers = await getAuthHeader();
      const resp = await fetch('/api/library/extract', {
        method: 'POST',
        headers,
        body: formData,
      });
      const data = await safeParseJsonResponse<{
        extractedText?: string;
        error?: string;
        warning?: string;
      }>(resp);
      if (!resp.ok) {
        notify('error', formatUserError(data.error, 'تعذر التحليل بالذكاء الاصطناعي.'));
        return;
      }
      const aiText = (data.extractedText || '').trim();
      if (!aiText) {
        notify('info', data.warning || 'لم يتم العثور على نص مقروء عبر الخادم.');
        return;
      }
      setNotePages((prev) =>
        prev.map((p) => (p.id === activePage.id ? { ...p, extractedText: aiText } : p))
      );
      setExtractedText((prev) =>
        ocrInsertMode === 'append' && prev.trim() ? `${prev.trim()}\n\n${aiText}` : aiText
      );
      notify('success', 'تم استخراج وتدقيق النص عبر الذكاء الاصطناعي بنجاح.');
    } catch {
      notify('error', 'فشل الاتصال بالخادم للتدقيق الإضافي.');
    } finally {
      setExtracting(false);
    }
  };

  const rotateActivePage = async () => {
    const active = notePages[activePageIndex];
    if (!active) return;
    const nextRot = (active.rotationDegrees + 90) % 360;
    let updatedPreview = active.enhancedUrl;
    try {
      const { previewDataUrl } = await preprocessHandwrittenImage(active.file, {
        enhanceHandwriting,
        rotationDegrees: nextRot,
      });
      updatedPreview = previewDataUrl;
    } catch {
      // keep existing preview if canvas fails
    }
    setNotePages((prev) =>
      prev.map((p) =>
        p.id === active.id ? { ...p, rotationDegrees: nextRot, enhancedUrl: updatedPreview } : p
      )
    );
  };

  const removeActivePage = () => {
    const active = notePages[activePageIndex];
    if (!active) return;
    URL.revokeObjectURL(active.originalUrl);
    const next = notePages.filter((p) => p.id !== active.id);
    setNotePages(next);
    setActivePageIndex((prevIdx) => Math.max(0, Math.min(prevIdx, next.length - 1)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !extractedText.trim()) {
      notify('error', 'يرجى إدخال عنوان المصدر والمحتوى النصي.');
      return;
    }

    const candidate: LibraryItem = {
      id: editingItem ? editingItem.id : makeId('lib'),
      title: title.trim(),
      stage,
      grade,
      system,
      subject,
      unit: unit.trim(),
      lesson: lesson.trim(),
      contentType,
      folder: folder.trim() || 'عام',
      description: description.trim(),
      extractedText: extractedText.trim().slice(0, 250000),
      fileName,
      fileMime,
      sharedWithStudents,
      targetGroupIds: sharedWithStudents ? targetGroupIds : [],
      ...(academicYear ? { academicYear } : {}),
      ...(curriculumId ? { curriculumId } : {}),
      ...(curriculumVersionId ? { curriculumVersionId } : {}),
      ...(curriculumSourceIds.length > 0 ? { curriculumSourceIds } : {}),
      ...(editingItem?.designTemplateId ? { designTemplateId: editingItem.designTemplateId } : {}),
      createdAt: editingItem?.createdAt || new Date().toISOString(),
    };

    if (!editingItem) {
      const dup = items.find(
        (i) =>
          i.title.trim().toLowerCase() === candidate.title.toLowerCase() &&
          i.grade === candidate.grade &&
          i.subject === candidate.subject
      );
      if (dup) {
        setDuplicateTarget({ existing: dup, pending: candidate });
        return;
      }
    }

    setSaving(true);
    try {
      await saveLibraryItem(candidate);
      notify('success', 'تم حفظ المصدر في المكتبة التعليمية وأصبح متاحاً للبحث وتوليد الامتحانات.');
      closeModal();
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const downloadText = (item: LibraryItem) => {
    const blob = new Blob([`${item.title}\n${item.grade} - ${item.subject}\n\n${item.extractedText}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const legacyStarterCount = useMemo(
    () =>
      items.filter((i) => isStarterPlaceholderId(i.id)).length +
      curriculumEntries.filter((c) => isStarterPlaceholderId(c.id)).length,
    [items, curriculumEntries]
  );

  const handlePurgeStarterPlaceholders = async () => {
    setStarterBusy(true);
    try {
      const res = await purgeStarterPlaceholderRecords({
        existingCurriculum: curriculumEntries,
        existingLibrary: items,
      });
      onPatchLibraryAndCurriculum?.({
        curriculumEntries: res.curriculumEntries,
        libraryItems: res.libraryItems,
      });
      await onRefresh();
      if (res.removedCount > 0) {
        notify(
          'success',
          `تم تنظيف وحذف ${res.removedCount} عنصر تجريبي قديم. يمكنك الآن الجلب المباشر عبر بحث Google الرسمي أو رفع ملفات PDF.`
        );
      } else {
        notify('info', 'المكتبة نظيفة بالفعل ولا تحتوي على بيانات تجريبية قديمة.');
      }
    } catch {
      notify('error', 'تعذر تنظيف البيانات التجريبية القديمة.');
    } finally {
      setStarterBusy(false);
    }
  };

  const handleRunAiAutoPopulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAutoFillBusy(true);
    try {
      const authHeader = await getAuthHeader();
      const resp = await fetch('/api/curriculum/auto-populate-stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          academicYear: autoFillYear,
          educationSystem: autoFillSystem,
          stage: autoFillStage,
          grade: autoFillGrade,
          term: autoFillTerm,
          subject: autoFillSubject,
          lessonCount: autoFillCount,
          customFocus: autoFillFocus.trim(),
        }),
      });
      const rawBody = await resp.text();
      let data: {
        lessons?: Array<{
          unit: string;
          unitOrder?: number;
          lesson: string;
          lessonOrder?: number;
          summary: string;
          objectives?: string[];
          keyConcepts?: string[];
          extractedText: string;
          sources?: Array<{
            id: string;
            title: string;
            url: string;
            domain: string;
            tier: 'official_moe' | 'official_azhar' | 'trusted_edu' | 'manual_upload';
            fileType: 'html' | 'pdf' | 'docx' | 'txt' | 'manual' | 'search_grounding';
            reliabilityScore: number;
            fetchedAt: string;
            status: 'extracted' | 'found' | 'missing';
          }>;
        }>;
        entries?: Array<{
          unit: string;
          unitOrder?: number;
          lesson: string;
          lessonOrder?: number;
          summary: string;
          objectives?: string[];
          keyConcepts?: string[];
          extractedText: string;
          sources?: Array<{
            id: string;
            title: string;
            url: string;
            domain: string;
            tier: 'official_moe' | 'official_azhar' | 'trusted_edu' | 'manual_upload';
            fileType: 'html' | 'pdf' | 'docx' | 'txt' | 'manual' | 'search_grounding';
            reliabilityScore: number;
            fetchedAt: string;
            status: 'extracted' | 'found' | 'missing';
          }>;
        }>;
        citations?: Array<{ title: string; uri: string }>;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawBody) as typeof data;
      } catch {
        data = { error: !resp.ok ? `تعذر قراءة استجابة الخادم (HTTP ${resp.status}).` : undefined };
      }
      const generatedList =
        Array.isArray(data.lessons) && data.lessons.length > 0
          ? data.lessons
          : Array.isArray(data.entries)
          ? data.entries
          : [];
      if (!resp.ok || generatedList.length === 0) {
        notify('error', data.error || 'تعذر جلب دروس المنهج عبر بحث Google.');
        return;
      }

      const now = new Date().toISOString();
      let savedCount = 0;
      for (const lsn of generatedList) {
        const entry: CurriculumEntry = {
          id: makeId('cur'),
          academicYear: autoFillYear,
          educationSystem: autoFillSystem,
          branch: 'عام',
          stage: autoFillStage,
          grade: autoFillGrade,
          term: autoFillTerm,
          subject: autoFillSubject,
          unit: lsn.unit || 'الوحدة الأولى',
          unitOrder: lsn.unitOrder || 1,
          lesson: lsn.lesson,
          lessonOrder: lsn.lessonOrder || savedCount + 1,
          summary: lsn.summary || '',
          objectives: lsn.objectives || [],
          keyConcepts: lsn.keyConcepts || [],
          extractedText: lsn.extractedText || lsn.summary || lsn.lesson,
          sources: (lsn.sources || []).map((s) => ({
            ...s,
            fileType:
              s.fileType === 'html' || s.fileType === 'pdf' || s.fileType === 'docx'
                ? s.fileType
                : s.fileType === 'txt' || s.fileType === 'search_grounding'
                ? 'text'
                : 'manual',
          })),
          status: 'معتمد',
          approvalStatus: 'approved',
          approvedForOutputs: true,
          activeVersionNumber: 1,
          versions: [],
          createdAt: now,
          updatedAt: now,
        };
        await saveCurriculumEntry(entry);
        await approveCurriculumEntry(entry, 'جلب واعتماد عبر بحث Google الرسمي');
        savedCount += 1;
      }

      await onRefresh();
      setAutoFillOpen(false);
      const citeCount = Array.isArray(data.citations) ? data.citations.length : 0;
      notify(
        'success',
        `تم البحث عبر Google وجلب ${savedCount} دروس موثقة لـ "${autoFillGrade} — ${autoFillSubject}"${
          citeCount > 0 ? ` (${citeCount} مرجع)` : ''
        } ومزامنتها في المكتبة ومركز المناهج!`
      );
    } catch {
      notify('error', 'حدث خطأ أثناء الاتصال بالخادم للبحث وتعبئة المرحلة.');
    } finally {
      setAutoFillBusy(false);
    }
  };

  const activePage = notePages[activePageIndex] || null;

  const filteredUnifiedCurriculum = useMemo(() => {
    const q = search.trim().toLowerCase();
    return curriculumEntries.filter((e) => {
      if (filterGrade && e.grade !== filterGrade) return false;
      if (filterSubject && e.subject !== filterSubject) return false;
      if (!q) return true;
      return `${e.lesson} ${e.unit} ${e.subject} ${e.grade} ${e.educationSystem} ${e.summary} ${e.extractedText}`
        .toLowerCase()
        .includes(q);
    });
  }, [curriculumEntries, filterGrade, filterSubject, search]);

  const filteredUnifiedPosters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedPosterDecks.filter((d) => {
      if (filterGrade && d.grade !== filterGrade) return false;
      if (filterSubject && d.subject !== filterSubject) return false;
      if (!q) return true;
      return `${d.title} ${d.subject} ${d.grade} ${d.unit || ''} ${d.lesson || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [publishedPosterDecks, filterGrade, filterSubject, search]);

  const filteredUnifiedDiploma = useMemo(() => {
    const q = search.trim().toLowerCase();
    return diplomaSources.filter((ds) => {
      if (filterSubject && ds.courseName !== filterSubject) return false;
      if (!q) return true;
      return `${ds.title} ${ds.courseName} ${ds.summary || ''} ${ds.extractedText}`
        .toLowerCase()
        .includes(q);
    });
  }, [diplomaSources, filterSubject, search]);

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold">
            المكتبة التعليمية الموحدة (<span className="tabular-nums">{items.length + curriculumEntries.length + publishedPosterDecks.length + diplomaSources.length}</span>)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            وصول موحد للمكتبة المركزية + دروس مركز المناهج + البوسترات المصوّرة + مكتبة الدبلومة التربوية، مع تعبئة ذكية لأي مرحلة
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoFillOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 text-xs font-extrabold min-h-[42px] whitespace-nowrap shrink-0 shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>جلب منهج عبر بحث Google</span>
          </button>
          {legacyStarterCount > 0 && (
            <button
              type="button"
              disabled={starterBusy}
              onClick={() => void handlePurgeStarterPlaceholders()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 text-xs font-bold min-h-[42px] whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف البيانات التجريبية القديمة ({legacyStarterCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSmartIngestMode('paste_only');
              setSmartIngestOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#0A192F] to-[#162C4E] border-2 border-[#C89B3C] text-white px-4 py-2.5 text-xs font-bold min-h-[42px] whitespace-nowrap shrink-0 shadow-sm hover:opacity-95 transition-opacity"
          >
            <Wand2 className="w-4 h-4 text-[#D4AF37]" />
            <span>المساعد التلقائي (نص/ملف ← تلخيص + انفوجرافيك)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSmartIngestMode('chat_atoms');
              setSmartIngestOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C]/60 bg-slate-900/5 dark:bg-slate-800/80 hover:bg-[#C89B3C]/15 text-slate-800 dark:text-slate-100 px-3.5 py-2.5 text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0 transition-colors"
          >
            <Bot className="w-4 h-4 text-[#C89B3C]" />
            <span>تقسيم كتاب لدروس (دردشة)</span>
          </button>
          <button
            type="button"
            onClick={() => openNew(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-amber-900 dark:text-amber-200 px-3.5 py-2.5 text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0 transition-colors"
          >
            <ScanText className="w-4 h-4 text-[#C89B3C]" />
            <span>تحويل مذكرة مكتوبة يدوياً</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoMergeModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-amber-600 to-[#C89B3C] text-[#0A192F] px-4 py-2.5 text-xs font-extrabold min-h-[42px] whitespace-nowrap shrink-0 shadow-sm hover:opacity-95"
          >
            <Sparkles className="w-4 h-4" />
            <span>لصق / رفع وتصنيف ودمج تراكمي</span>
          </button>
          <button
            type="button"
            onClick={() => openNew(false)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-3.5 py-2.5 text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>رفع ملف PDF/Word أو تحرير يدوي</span>
          </button>
        </div>
      </div>

      {/* Unified Libraries Hub Strip + Smart Views */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {(
          [
            {
              id: 'library' as const,
              title: 'المكتبة المركزية',
              sub: 'الملخصات، المذكرات، الملفات المرفوعة',
              count: items.length,
            },
            {
              id: 'hierarchy' as const,
              title: 'الشجرة الهرمية للمناهج',
              sub: 'المرحلة ← الصف ← المادة ← الوحدات ← الدروس',
              count: curriculumEntries.length,
            },
            {
              id: 'unified_search' as const,
              title: 'البحث الموحد الشامل (7)',
              sub: 'الملفات، الدروس، المذكرات، الأسئلة، البوسترات',
              count: items.length + curriculumEntries.length + curriculumNotebooks.length + generatedProducts.length,
            },
            {
              id: 'legacy_audit' as const,
              title: 'فحص المكتبة القديمة',
              sub: 'اكتشاف النواقص والتكرار والإصلاح الانتقائي',
              count: items.filter((i) => !i.curriculumId).length,
            },
            {
              id: 'curriculum' as const,
              title: 'مكتبة مركز المناهج',
              sub: 'عام، بكالوريا، أزهر، دبلومة (جاهز للتعديل)',
              count: curriculumEntries.length,
            },
            {
              id: 'posters' as const,
              title: 'البوسترات والانفوجرافيك المصوّر',
              sub: 'الملخصات والكتيبات المصممة للطلاب',
              count: publishedPosterDecks.length,
            },
            {
              id: 'diploma' as const,
              title: 'مكتبة الدبلومة التربوية',
              sub: 'المقررات والملازم التربوية',
              count: diplomaSources.length,
            },
          ]
        ).map((tab) => {
          const active = unifiedScope === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setUnifiedScope(tab.id)}
              className={`rounded-2xl border p-3.5 text-right transition-all ${
                active
                  ? 'border-[#C89B3C] bg-[#0A192F] text-white shadow-md'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-extrabold ${active ? 'text-[#FDE68A]' : 'text-slate-900 dark:text-white'}`}>
                  {tab.title}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg text-xs font-black tabular-nums ${
                    active ? 'bg-[#C89B3C] text-[#0A192F]' : 'bg-slate-100 dark:bg-slate-800 text-[#C89B3C]'
                  }`}
                >
                  {tab.count}
                </span>
              </div>
              <p className={`text-[11px] mt-1 line-clamp-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                {tab.sub}
              </p>
            </button>
          );
        })}
      </div>

      {unifiedScope === 'hierarchy' && (
        <SmartHierarchyExplorer
          curriculumEntries={curriculumEntries}
          libraryItems={items}
          settings={settings}
          onPatchSettings={(next) => onPatchLibraryAndCurriculum?.({ settings: next })}
          onOpenLessonInCurriculum={() => onNavigateToSection?.('curriculum_hub')}
          onOpenItemPreview={(it) => setPreviewItem(it)}
          onOpenProductionCenter={onOpenProductionCenter}
          notify={notify}
        />
      )}

      {unifiedScope === 'unified_search' && (
        <UnifiedCrossLibrarySearch
          libraryItems={items}
          curriculumEntries={curriculumEntries}
          curriculumNotebooks={curriculumNotebooks}
          generatedProducts={generatedProducts}
          questionBank={questionBank}
          exams={exams}
          publishedPosterDecks={publishedPosterDecks}
          onNavigateToSection={onNavigateToSection}
          onPreviewLibraryItem={(it) => setPreviewItem(it)}
        />
      )}

      {unifiedScope === 'legacy_audit' && (
        <LegacyLibraryScannerPanel
          libraryItems={items}
          curriculumEntries={curriculumEntries}
          exams={exams}
          curriculumNotebooks={curriculumNotebooks}
          generatedProducts={generatedProducts}
          publishedPosterDecks={publishedPosterDecks}
          classificationPreferences={classificationPreferences}
          onRefresh={onRefresh}
          onNavigateToSection={onNavigateToSection}
          onOpenProductionCenter={onOpenProductionCenter}
          onOpenPosterPrefill={(it) => onOpenItemInPosterStudio?.(it)}
          notify={notify}
        />
      )}

      {unifiedScope === 'library' && (
        <>
      {/* Library View Filter Tabs & Atomic Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
          {(
            [
              { id: 'all', label: `الكل (${items.length})` },
              { id: 'sources', label: 'المصادر والمحتوى' },
              { id: 'created', label: 'مكتبة الإنتاج والإنشاء' },
              { id: 'summaries', label: 'الملخصات والمذكرات' },
              {
                id: 'trash',
                label: `سلة المحذوفات (${
                  isOwner && cloudTrashRecords.length > 0
                    ? new Set([
                        ...trashItems.map((x) => x.item.id),
                        ...cloudTrashRecords.map((c) => c.entityId),
                      ]).size
                    : trashItems.length
                })`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setLibrarySection(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                librarySection === t.id
                  ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {librarySection !== 'trash' && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>البطاقات</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('atomic')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'atomic'
                  ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Atom className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>العرض الذري (وحدات ودروس)</span>
            </button>
          </div>
        )}
      </div>

      {librarySection === 'trash' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-display font-bold">
                سلة المحذوفات السحابية والاستعادة الموحدة
              </h3>
              <p className="text-xs text-slate-500">
                تجمع سجل المحذوفات السحابي (للمالك) ونسخ المتصفح المؤقتة لاستعادة أي مصدر أو درس بضغطة واحدة
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isOwner && (
                <button
                  type="button"
                  disabled={cloudTrashLoading}
                  onClick={() => void refreshCloudTrash()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudTrashLoading ? 'animate-spin' : ''}`} />
                  <span>تحديث السلة السحابية</span>
                </button>
              )}
              {trashItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTrashItems([]);
                    notify('info', 'تم تفريغ السلة المحلية المؤقتة.');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 text-xs font-semibold"
                >
                  تفريغ السلة المحلية
                </button>
              )}
            </div>
          </div>

          {(() => {
            const cloudEntityIds = new Set(cloudTrashRecords.map((c) => c.entityId));
            const localOnlyTrash = trashItems.filter((entry) => !cloudEntityIds.has(entry.item.id));
            const totalItemsCount = cloudTrashRecords.length + localOnlyTrash.length;
            if (cloudTrashLoading && cloudTrashRecords.length === 0) {
              return <p className="py-10 text-center text-sm text-slate-400">جاري تحميل سلة المحذوفات السحابية...</p>;
            }
            if (totalItemsCount === 0) {
              return <p className="py-10 text-center text-sm text-slate-400">سلة المحذوفات فارغة حالياً.</p>;
            }
            return (
              <div className="space-y-3">
                {cloudTrashRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/20 dark:bg-slate-900/50 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#0A192F] text-[#FDE68A] text-[10px] font-bold">
                          سحابي موحد · {rec.entityType}
                        </span>
                        {rec.isCascadeBundle && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 text-[10px] font-bold">
                            حزمة جذور (+{rec.linkedRecordsCount || 0} مرتبط)
                          </span>
                        )}
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {rec.title}
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {rec.subtitle ? `${rec.subtitle} · ` : ''}حُذف في {String(rec.deletedAt || '').slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await restoreDeletedRecordAsOwner(rec);
                            setTrashItems((prev) => prev.filter((x) => x.item.id !== rec.entityId));
                            setCloudTrashRecords((prev) => prev.filter((x) => x.id !== rec.id));
                            notify('success', `تمت استعادة "${rec.title}" من السلة السحابية بنجاح.`);
                            await onRefresh();
                          } catch (err) {
                            notify('error', formatUserError(err, 'تعذر استعادة السجل من السلة السحابية.'));
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-xs font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>استعادة للمنصة</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await permanentlyDeleteTrashRecordAsOwner(rec.id, rec.title);
                            setTrashItems((prev) => prev.filter((x) => x.item.id !== rec.entityId));
                            setCloudTrashRecords((prev) => prev.filter((x) => x.id !== rec.id));
                            notify('info', 'تم المسح النهائي من السلة السحابية.');
                          } catch (err) {
                            notify('error', formatUserError(err, 'تعذر المسح النهائي من السلة.'));
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 px-3 py-1.5 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف نهائي</span>
                      </button>
                    </div>
                  </div>
                ))}

                {localOnlyTrash.map((entry) => (
                  <div
                    key={`${entry.item.id}_${entry.deletedAt}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {entry.item.title}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        نسخة متصفح · {entry.item.subject} · {entry.item.grade} · حُذف في {entry.deletedAt.slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveLibraryItem(entry.item);
                          setTrashItems((prev) => prev.filter((x) => x.item.id !== entry.item.id));
                          notify('success', `تمت استعادة "${entry.item.title}" إلى المكتبة التعليمية.`);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-xs font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>استعادة للمكتبة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTrashItems((prev) => prev.filter((x) => x.item.id !== entry.item.id));
                          notify('info', 'تم الحذف النهائي من السلة.');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 px-3 py-1.5 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف نهائي</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      ) : (
        <>
      {/* Deep Search Engine Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث داخل العناوين والوحدات والدروس ونصوص المذكرات..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-sm"
          />
        </div>
        <select
          value={filterGrade}
          onChange={(e) => setFilterGrade(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">كل الصفوف</option>
          {ALL_GRADES.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <select
          value={filterSubject}
          onChange={(e) => setFilterSubject(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">كل المواد</option>
          {subjectOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">كل أنواع المحتوى</option>
          {LIBRARY_CONTENT_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select
          value={filterFolder}
          onChange={(e) => setFilterFolder(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">كل المجلدات</option>
          {folders.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
      </div>

      {/* Items Grid or Atomic Curriculum Tree */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-12 text-center">
          <BookOpen className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
          <p className="text-sm font-semibold">لا توجد مصادر مطابقة للبحث في المكتبة</p>
          <p className="mt-1 text-xs text-slate-500">
            استخدم مساعد ChatGPT لإضافة الكتب والنصوص وتصنيفها ذرياً، أو ارفع ملف PDF أو Word أو صوّر المذكرات.
          </p>
        </div>
      ) : viewMode === 'atomic' ? (
        <div className="space-y-4">
          {Array.from(
            filtered.reduce((trackMap, item) => {
              const trackKey = `${item.subject} — ${item.grade}`;
              const bucket = trackMap.get(trackKey) || [];
              bucket.push(item);
              trackMap.set(trackKey, bucket);
              return trackMap;
            }, new Map<string, LibraryItem[]>())
          ).map(([trackLabel, trackItems]) => {
            const unitGroups = Array.from(
              trackItems.reduce((uMap, item) => {
                const uName = item.unit?.trim() || 'وحدة عامة / دروس غير مصنفة بوحدة';
                const uList = uMap.get(uName) || [];
                uList.push(item);
                uMap.set(uName, uList);
                return uMap;
              }, new Map<string, LibraryItem[]>())
            );
            return (
              <div
                key={trackLabel}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                      {trackLabel}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {trackItems.length} مصدر محفوظ · {unitGroups.length} وحدة / قسم
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (onCreateExamFromItems) {
                        onCreateExamFromItems(trackItems);
                      } else {
                        onCreateExamFromItem(trackItems[0]);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>امتحان شامل على كل دروس المسار ({trackItems.length})</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {unitGroups.map(([unitLabel, unitItems]) => {
                    const lessonAtoms = Array.from(
                      unitItems.reduce((lMap, item) => {
                        const lKey = item.lesson?.trim() || item.title.trim();
                        const lArr = lMap.get(lKey) || [];
                        lArr.push(item);
                        lMap.set(lKey, lArr);
                        return lMap;
                      }, new Map<string, LibraryItem[]>())
                    );
                    return (
                      <div
                        key={unitLabel}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#091426] p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                            <Folder className="w-3.5 h-3.5 text-[#C89B3C]" />
                            <span>{unitLabel}</span>
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {lessonAtoms.length} ذرة درس · {unitItems.length} مصدر
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {lessonAtoms.map(([lessonLabel, atomSources]) => {
                            const totalWords = atomSources.reduce(
                              (acc, s) => acc + (s.extractedText.trim() ? s.extractedText.trim().split(/\s+/).length : 0),
                              0
                            );
                            return (
                              <div
                                key={lessonLabel}
                                className="rounded-xl border border-[#C89B3C]/35 bg-white dark:bg-[#0D1B30] p-3.5 flex flex-col justify-between gap-2.5 shadow-sm"
                              >
                                <div className="space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                      <Atom className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                                      <span>{lessonLabel}</span>
                                    </span>
                                    <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                                      {atomSources.length} مصدر
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 tabular-nums">
                                    إجمالي النصوص: {totalWords.toLocaleString()} كلمة
                                  </p>
                                  <div className="space-y-1 pt-1">
                                    {atomSources.slice(0, 3).map((src) => (
                                      <div
                                        key={src.id}
                                        className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/70 rounded-lg px-2 py-1"
                                      >
                                        <span className="truncate">{src.title}</span>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewItem(src)}
                                            className="p-0.5 hover:text-[#C89B3C]"
                                            title="معاينة"
                                          >
                                            <Eye className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openEdit(src)}
                                            className="p-0.5 hover:text-blue-500"
                                            title="تعديل"
                                          >
                                            <Edit3 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                    {atomSources.length > 3 && (
                                      <p className="text-[11px] text-slate-400">
                                        + {atomSources.length - 3} مصادر أخرى داخل هذا الدرس
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onCreateExamFromItems) {
                                      onCreateExamFromItems(atomSources);
                                    } else {
                                      onCreateExamFromItem(atomSources[0]);
                                    }
                                  }}
                                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C89B3C]/15 hover:bg-[#C89B3C]/25 text-amber-900 dark:text-amber-200 py-2 text-xs font-bold"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>إنشاء امتحان على هذه الذرة ({atomSources.length})</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1">
                    <Folder className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>{item.folder || 'عام'}</span>
                  </span>
                  <span>{item.contentType}</span>
                </div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white line-clamp-1">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {item.subject} · {item.grade} · {item.system}
                  {item.sharedWithStudents ? ' · متاح للطلاب' : ''}
                </p>
                {(item.unit || item.lesson) && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {item.unit} {item.lesson ? `— ${item.lesson}` : ''}
                  </p>
                )}
                {(item.curriculumId || item.academicYear) && (
                  <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] font-bold">
                    {item.academicYear && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {item.academicYear}
                      </span>
                    )}
                    {item.curriculumId && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                        منهج معتمد{item.curriculumVersionId ? ` v${item.curriculumVersionId}` : ''}
                      </span>
                    )}
                  </div>
                )}
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                  {item.extractedText}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={oneClickPackId === item.id}
                    onClick={async () => {
                      if ((item.extractedText || '').trim().length < 25) {
                        notify('info', 'أضف نصاً أوضح للمذكرة أولاً ليتم تحويلها تلقائياً.');
                        return;
                      }
                      setOneClickPackId(item.id);
                      try {
                        notify('info', `جاري تجهيز الحزمة الكاملة لـ «${item.title}» (إنفوجرافيك كامل + مراجعة سريعة + امتحان)...`);
                        // 1. Save quick review flashcards locally
                        const quickLines = item.extractedText
                          .split(/[\n.!؟]+/)
                          .map((s) => s.trim())
                          .filter((s) => s.length >= 20 && s.length <= 180)
                          .slice(0, 12);
                        try {
                          localStorage.setItem(
                            `quick_cards_${item.id}`,
                            JSON.stringify({ title: item.title, cards: quickLines, updatedAt: new Date().toISOString() })
                          );
                        } catch {
                          // ignore localStorage error
                        }
                        // 2. Compose & publish complete zero-truncation infographic
                        const headers = await getAuthHeader();
                        const resp = await fetch('/api/poster-studio/compose', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', ...headers },
                          body: JSON.stringify({
                            text: item.extractedText.trim(),
                            mode: 'auto',
                            title: item.title,
                            subject: item.subject || 'عام',
                            grade: item.grade || 'الكل',
                            stage: item.stage || 'المرحلة الإعدادية',
                            term: 'الترم الأول 2026 / 2027',
                            teacherName: settings?.teacherName || 'MR. Ahmed Aboo',
                            teacherSubtitle: `معلم ${item.subject || ''}`,
                            phonePrimary: settings?.phones?.[0] || '',
                            themeId: 'royal_navy_gold',
                            includeAnswerKey: true,
                            density: 'balanced',
                            fidelityMode: 'strict_original',
                            targetPages: 0,
                            pageSize: 'a4_portrait',
                            includeIllustrations: true,
                          }),
                        });
                        const data = await safeParseJsonResponse<{ blueprint?: PosterDeckBlueprint; error?: string }>(resp);
                        if (resp.ok && data.blueprint) {
                          const now = new Date().toISOString();
                          await savePublishedPosterDeck({
                            id: makeId('poster'),
                            title: item.title.slice(0, 200),
                            subject: item.subject || 'عام',
                            stage: item.stage || 'المرحلة الإعدادية',
                            grade: item.grade || 'الكل',
                            term: '',
                            unit: item.unit || undefined,
                            lesson: item.lesson || undefined,
                            audience: 'school',
                            sharedWithStudents: true,
                            sharedWithDiploma: false,
                            blueprint: data.blueprint,
                            pageCount: data.blueprint.pages.length,
                            createdAt: now,
                            updatedAt: now,
                          });
                          notify('success', `تم إنشاء ونشر الإنفوجرافيك الكامل (${data.blueprint.pages.length} صفحة) + حفظ ${quickLines.length} بطاقة مراجعة — جاري فتح منشئ الامتحان!`);
                        } else {
                          notify('info', `تم حفظ ${quickLines.length} بطاقة مراجعة سريعة — جاري فتح منشئ الامتحان.`);
                        }
                        onCreateExamFromItem(item);
                      } catch {
                        notify('error', 'تعذر إكمال التحويل التلقائي للإنفوجرافيك الآن — تم فتح منشئ الامتحان.');
                        onCreateExamFromItem(item);
                      } finally {
                        setOneClickPackId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] text-[#0A192F] px-2.5 py-1.5 text-xs font-black hover:brightness-105 whitespace-nowrap shrink-0 disabled:opacity-60"
                    title="زر واحد: يحوّل المذكرة لإنفوجرافيك كامل + بطاقات مراجعة + يفتح منشئ الامتحان"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{oneClickPackId === item.id ? 'جاري التجهيز...' : 'حزمة كاملة (زر واحد)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateExamFromItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C]/15 text-amber-900 dark:text-amber-300 px-2.5 py-1.5 text-xs font-bold hover:bg-[#C89B3C]/25 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>إنشاء امتحان</span>
                  </button>
                  {onOpenItemInPosterStudio && (
                    <button
                      type="button"
                      onClick={() => onOpenItemInPosterStudio(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-xs font-bold hover:bg-[#102A43] whitespace-nowrap shrink-0"
                      title="تحويل النص إلى بوسترات وانفوجرافيك مصوّر"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>إنفوجرافيك كامل</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleSpeakText(item.id, item.extractedText)}
                    className={`p-2 rounded-lg ${
                      speakingId === item.id
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title={speakingId === item.id ? 'إيقاف القراءة الصوتية' : 'استماع صوتي للملخص'}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="معاينة النص"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadText(item)}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="تنزيل النص"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="p-2 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                    title="تعديل"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
        </>
      )}
        </>
      )}

      {/* Unified Tab 2: Curriculum Hub Entries */}
      {unifiedScope === 'curriculum' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px] relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث داخل دروس مركز المناهج لكل المراحل..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoFillOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>توليد وتعبئة دروس مرحلة جديدة</span>
              </button>
              {onNavigateToSection && (
                <button
                  type="button"
                  onClick={() => onNavigateToSection('curriculum_hub')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>فتح مركز المناهج للتعديل الكامل</span>
                </button>
              )}
            </div>
          </div>

          {filteredUnifiedCurriculum.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center space-y-3">
              <p className="text-sm font-bold">لا توجد دروس مطابقة في مركز المناهج</p>
              <button
                type="button"
                onClick={() => setAutoFillOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-extrabold"
              >
                <Sparkles className="w-4 h-4" />
                <span>بحث وجلب المنهج الرسمي عبر Google</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredUnifiedCurriculum.map((ce) => (
                <div
                  key={ce.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                        {ce.educationSystem}
                      </span>
                      <span className="text-slate-500 font-semibold">{ce.academicYear}</span>
                    </div>
                    <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                      {ce.lesson}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {ce.grade} · {ce.subject} · {ce.unit}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {ce.summary || ce.extractedText}
                    </p>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPosterPrefillInStudio?.({
                          title: `${ce.lesson} — ${ce.unit}`,
                          rawText: `${ce.unit}: ${ce.lesson}\n\n${ce.summary}\n\n${ce.extractedText}`,
                          mode: 'infographic_split',
                          subject: ce.subject,
                          grade: ce.grade,
                          stage: ce.stage,
                          system: ce.educationSystem,
                          academicYear: ce.academicYear,
                          curriculumId: ce.id,
                          curriculumVersionId: ce.activeVersionNumber,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>بوستر مصور</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateExamFromItem({
                          id: `cur_sync_${ce.id}`,
                          title: `${ce.lesson} — ${ce.unit}`,
                          stage: (ce.stage || 'المرحلة الإعدادية') as StageType,
                          grade: ce.grade,
                          system: ce.educationSystem,
                          subject: ce.subject,
                          unit: ce.unit,
                          lesson: ce.lesson,
                          contentType: 'ملخص',
                          extractedText: `${ce.summary}\n\n${ce.extractedText}`,
                          curriculumId: ce.id,
                          createdAt: ce.createdAt,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C]/15 text-amber-900 dark:text-amber-300 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>إنشاء امتحان</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAuditingCurriculumId((cur) => (cur === ce.id ? null : ce.id))
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                        auditingCurriculumId === ce.id
                          ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                          : 'border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>فحص وتعديل بجوجل</span>
                    </button>
                    {onNavigateToSection && (
                      <button
                        type="button"
                        onClick={() => onNavigateToSection('curriculum_hub')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>تعديل</span>
                      </button>
                    )}
                  </div>
                  {auditingCurriculumId === ce.id && (
                    <div className="pt-2">
                      <GoogleAiAuditPanel
                        mode="curriculum_entry"
                        title={`${ce.unit} — ${ce.lesson}`}
                        subject={ce.subject}
                        grade={ce.grade}
                        text={`${ce.summary ? `${ce.summary}\n\n` : ''}${ce.extractedText}`}
                        compactLabel={`تدقيق وتعديل درس "${ce.lesson}" ببحث جوجل`}
                        notify={notify}
                        onApplyIssueFix={async (issue) => {
                          const updatedText = issue.patchedText
                            ? issue.patchedText
                            : `${ce.extractedText}\n\n[تصحيح معتمد]: ${issue.suggestedFix}`;
                          const updatedEntry: CurriculumEntry = {
                            ...ce,
                            extractedText: updatedText,
                            updatedAt: new Date().toISOString(),
                          };
                          await saveCurriculumEntry(updatedEntry);
                          onPatchLibraryAndCurriculum?.({
                            curriculumEntries: curriculumEntries.map((x) =>
                              x.id === ce.id ? updatedEntry : x
                            ),
                          });
                          await onRefresh();
                        }}
                        onRestoreOriginal={async (_origItems, origText) => {
                          if (typeof origText !== 'string') return;
                          const restoredEntry: CurriculumEntry = {
                            ...ce,
                            extractedText: origText,
                            updatedAt: new Date().toISOString(),
                          };
                          await saveCurriculumEntry(restoredEntry);
                          onPatchLibraryAndCurriculum?.({
                            curriculumEntries: curriculumEntries.map((x) =>
                              x.id === ce.id ? restoredEntry : x
                            ),
                          });
                          await onRefresh();
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unified Tab 3: Published Poster Decks */}
      {unifiedScope === 'posters' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px] relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث داخل البوسترات والملخصات المصورة..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-sm"
              />
            </div>
            {onNavigateToSection && (
              <button
                type="button"
                onClick={() => onNavigateToSection('poster_studio')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>تصميم بوستر جديد في الاستوديو</span>
              </button>
            )}
          </div>

          {filteredUnifiedPosters.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center text-sm text-slate-500">
              لا توجد بوسترات منشورة بعد — يمكنك تحويل أي ملخص من المكتبة إلى بوستر مصور بضغطة زر.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredUnifiedPosters.map((deck) => (
                <div
                  key={deck.id}
                  className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-bold text-[#C89B3C]">{deck.subject}</span>
                      <span className="tabular-nums">{deck.pageCount} صفحات</span>
                    </div>
                    <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                      {deck.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {deck.grade} {deck.unit ? `· ${deck.unit}` : ''}
                    </p>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPosterDeckInStudio?.(deck)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>فتح وتعديل في استوديو البوسترات</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unified Tab 4: Educational Diploma Sources */}
      {unifiedScope === 'diploma' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px] relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث داخل مصادر وملازم الدبلومة التربوية..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-sm"
              />
            </div>
            {onNavigateToSection && (
              <button
                type="button"
                onClick={() => onNavigateToSection('teacher_diploma')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>فتح مكتبة الدبلومة التربوية بالكامل</span>
              </button>
            )}
          </div>

          {filteredUnifiedDiploma.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center text-sm text-slate-500">
              لا توجد مصادر دبلومة مطابقة حالياً — كما تجد دروس الدبلومة التأسيسية جاهزة في المكتبة المركزية ومركز المناهج.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredUnifiedDiploma.map((ds) => (
                <div
                  key={ds.id}
                  className="rounded-2xl border border-purple-200 dark:border-purple-900/50 bg-white dark:bg-[#0D1B30] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                      {ds.courseName}
                    </p>
                    <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                      {ds.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                      {ds.summary || ds.extractedText}
                    </p>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPosterPrefillInStudio?.({
                          title: ds.title,
                          rawText: ds.extractedText || ds.summary || '',
                          mode: ds.docCategory === 'revision' ? 'final_revision' : 'infographic_split',
                          subject: ds.courseName,
                          stage: 'الدبلومة التربوية (التربوي)',
                          grade: 'الدبلومة التربوية العامة (نظام السنة الواحدة)',
                          audience: 'diploma',
                          themeId: 'purple_pedagogy',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>بوستر مصور</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Library + Tesseract OCR Studio Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div
            className={`w-full ${
              notePages.length > 0 ? 'max-w-6xl' : 'max-w-3xl'
            } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 shadow-xl my-4 sm:my-8`}
          >
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-display font-bold">
                  {editingItem
                    ? 'تعديل المصدر التعليمي'
                    : handwritingStudioFocused
                    ? 'تحويل المذكرات المكتوبة يدوياً إلى نصوص (Tesseract.js)'
                    : 'إضافة محتوى أو رفع ملف للمكتبة'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  استخراج النصوص من صور الدفاتر والمذكرات مباشرة داخل المتصفح مع إمكانية التعديل والبحث الفوري
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingItem && !handwritingStudioFocused && (
              <div className="mb-4 rounded-xl border border-[#C89B3C]/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-100">
                  تريد لصق نص فقط أو إمساكه دون ملء كل الخانات؟ جرّب نافذة اللصق السريع بالتحديد التلقائي للصف والمادة.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    setSmartIngestMode('paste_only');
                    setSmartIngestOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-xs font-bold hover:opacity-90"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>فتح نافذة لصق وإمساك النص فقط</span>
                </button>
              </div>
            )}

            {/* Hidden File Inputs for Handwritten Notes & Mobile Camera */}
            <input
              ref={handwrittenInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={(e) => {
                void handleHandwrittenImagesSelected(e.target.files, notePages.length > 0);
                e.target.value = '';
              }}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                void handleHandwrittenImagesSelected(e.target.files, notePages.length > 0);
                e.target.value = '';
              }}
              className="hidden"
            />

            {/* Dual Upload Panel: Handwritten Images (Tesseract.js) + Documents (PDF/Word/TXT) */}
            <div className="mb-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Tesseract.js Handwritten Note Scanner Box */}
              <div className="rounded-xl border border-dashed border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ScanText className="w-5 h-5 text-[#C89B3C] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      صور المذكرات المكتوبة يدوياً (Tesseract.js OCR)
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      ارفع صورة أو عدة صفحات من كراسة أو مذكرة مكتوبة بخط اليد لقراءتها وتحريرها
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={ocrRunning || extracting}
                    onClick={() => handwrittenInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <FileImage className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{notePages.length > 0 ? 'إضافة صور صفحات' : 'اختيار صور المذكرة'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={ocrRunning || extracting}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>التقاط بالكاميرا</span>
                  </button>
                </div>
              </div>

              {/* Standard PDF / Word / TXT Document Box */}
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Upload className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      ملفات PDF أو Word (.docx) أو نصوص
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      استخراج مباشر للنصوص من الكتب والملخصات الرقمية أو الصور عبر الخادم
                    </p>
                  </div>
                </div>
                <div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{extracting ? 'جاري استخراج الملف...' : 'اختيار ملف PDF / Word'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                      onChange={handleDocumentOrImageUpload}
                      disabled={extracting || ocrRunning}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Tesseract.js OCR Options Bar */}
            {(handwritingStudioFocused || notePages.length > 0 || ocrRunning) && (
              <div className="mb-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        لغة المذكرة:
                      </label>
                      <select
                        value={ocrLang}
                        onChange={(e) => setOcrLang(e.target.value as OcrLanguage)}
                        disabled={ocrRunning}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="ara">العربية فقط (موصى به)</option>
                        <option value="ara+eng">العربية + الإنجليزية</option>
                        <option value="eng">الإنجليزية فقط</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        إدراج النص:
                      </label>
                      <select
                        value={ocrInsertMode}
                        onChange={(e) => setOcrInsertMode(e.target.value as 'replace' | 'append')}
                        disabled={ocrRunning}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="replace">استبدال النص الحالي</option>
                        <option value="append">إضافة في نهاية النص</option>
                      </select>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={enhanceHandwriting}
                        onChange={(e) => setEnhanceHandwriting(e.target.checked)}
                        disabled={ocrRunning}
                        className="rounded border-slate-300 accent-[#0A192F]"
                      />
                      <span>تحسين التباين للخط اليدوي</span>
                    </label>
                  </div>

                  {notePages.length > 0 && (
                    <div className="flex items-center gap-2">
                      {ocrRunning ? (
                        <button
                          type="button"
                          onClick={() => void activeOcrRef.current?.cancel()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>إيقاف التحليل</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void runTesseractOnPages(notePages, ocrInsertMode, false)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>إعادة قراءة كل الصفحات</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Live OCR Progress Indicator */}
                {ocrRunning && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {ocrStatusText || 'جاري التحليل الضوئي...'}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#0A192F] dark:text-[#D4AF37]">
                        {ocrProgress}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#C89B3C] transition-all duration-200"
                        style={{ width: `${Math.max(4, ocrProgress)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Main Form + Optional Side-by-Side Handwritten Image Proofreader */}
            <form
              onSubmit={handleSave}
              className={notePages.length > 0 ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 items-start' : 'space-y-4'}
            >
              {/* Form & Editable Extracted Text Column */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">عنوان المصدر / الدرس *</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="مثال: مذكرة النحو - الدرس الأول"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">نوع المحتوى</label>
                    <select
                      value={contentType}
                      onChange={(e) => setContentType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      {LIBRARY_CONTENT_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">المرحلة</label>
                    <select
                      value={stage}
                      onChange={(e) => {
                        const st = e.target.value as StageType;
                        setStage(st);
                        setGrade((GRADES_BY_STAGE[st] || ALL_GRADES)[0]);
                        if (!editingItem && st === 'الدبلومة التربوية (التربوي)') {
                          setSystem('الدبلومة التربوية');
                          if (subjectOptions.includes('التربوي')) setSubject('التربوي');
                          if (folder === 'المناهج الأساسية') setFolder('مذكرات وكتب التربوي');
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">الصف</label>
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
                  <div>
                    <label className="block text-xs font-semibold mb-1">النظام</label>
                    <select
                      value={system}
                      onChange={(e) => setSystem(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                    >
                      {Array.from(new Set([...SYSTEMS, ...(settings?.customEducationSystems || [])])).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">المادة</label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                    >
                      {subjectOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {curriculumEntries.some((c) => c.status === 'معتمد' || c.approvalStatus === 'approved' || c.approvedForOutputs) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">ربط بدرس معتمد من مركز المناهج (اختياري)</label>
                      <select
                        value={curriculumId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setCurriculumId(id);
                          const entry = curriculumEntries.find((c) => c.id === id);
                          if (entry) {
                            setStage(entry.stage as StageType);
                            setGrade(entry.grade);
                            setSystem(entry.educationSystem);
                            setSubject(entry.subject);
                            setUnit(entry.unit);
                            setLesson(entry.lesson);
                            setAcademicYear(entry.academicYear);
                            setCurriculumVersionId(entry.activeVersionNumber);
                            setCurriculumSourceIds((entry.sources || []).map((s) => s.id));
                          } else {
                            setCurriculumVersionId(undefined);
                            setCurriculumSourceIds([]);
                          }
                        }}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        <option value="">بدون ربط مباشر</option>
                        {curriculumEntries
                          .filter((c) => c.status === 'معتمد' || c.approvalStatus === 'approved' || c.approvedForOutputs)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.academicYear} · {c.educationSystem} · {c.grade} · {c.lesson}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">السنة الدراسية</label>
                      <select
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        {Array.from(new Set([...(settings?.academicYears || []), ...DEFAULT_ACADEMIC_YEARS, academicYear].filter(Boolean))).map((y) => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">الوحدة</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">الدرس</label>
                    <input
                      type="text"
                      value={lesson}
                      onChange={(e) => setLesson(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">المجلد</label>
                    <input
                      type="text"
                      list="library-folders-list"
                      value={folder}
                      onChange={(e) => setFolder(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <datalist id="library-folders-list">
                      {folders.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold">
                      المحتوى النصي القابل للتعديل والبحث *
                    </label>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {extractedText.trim()
                        ? `${extractedText.trim().split(/\s+/).length} كلمة · ${extractedText.length} حرف`
                        : 'فارغ'}
                    </span>
                  </div>
                  <textarea
                    required
                    rows={notePages.length > 0 ? 11 : 7}
                    value={extractedText}
                    onChange={(e) => setExtractedText(e.target.value)}
                    placeholder="سيظهر النص المستخرج من صورة المذكرة هنا لتعديله وتنقيحه قبل الحفظ..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm leading-relaxed"
                  />
                </div>

                {/* Student Library Visibility Control */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sharedWithStudents}
                      onChange={(e) => setSharedWithStudents(e.target.checked)}
                      className="rounded border-slate-300 accent-[#0A192F]"
                    />
                    <span>إتاحة هذا المصدر للطلاب في صفحة "مكتبتي التعليمية"</span>
                  </label>
                  {sharedWithStudents && groups.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-500">
                        تحديد مجموعات معينة (اتركها غير محددة لإتاحة المصدر لجميع طلاب هذا الصف):
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {groups
                          .filter((g) => g.status === 'active')
                          .map((g) => {
                            const checked = targetGroupIds.includes(g.id);
                            return (
                              <label
                                key={g.id}
                                className="inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setTargetGroupIds((prev) =>
                                      checked ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                                    )
                                  }
                                />
                                <span>{g.name}</span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Google AI Audit inside Add/Edit Modal */}
                {extractedText.trim().length >= 15 && (
                  <GoogleAiAuditPanel
                    mode={contentType === 'مراجعة' ? 'revision' : 'library_note'}
                    title={title || 'مذكرة دراسية'}
                    subject={subject}
                    grade={grade}
                    text={extractedText}
                    notify={notify}
                    compactLabel="فحص المذكرة بمُدقق جوجل قبل الحفظ"
                    onApplyIssueFix={(issue) => {
                      if (issue.patchedText) {
                        setExtractedText(issue.patchedText);
                      } else if (issue.suggestedFix) {
                        setExtractedText((prev) => `${prev}\n\n[تصحيح مقترح]: ${issue.suggestedFix}`);
                      }
                    }}
                  />
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm min-h-[42px]"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving || ocrRunning}
                    className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-sm font-semibold min-h-[42px] disabled:opacity-60"
                  >
                    {saving ? 'جاري الحفظ...' : 'حفظ في المكتبة'}
                  </button>
                </div>
              </div>

              {/* Side-by-Side Handwritten Note Preview Column */}
              {activePage && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-bold">معاينة المذكرة الأصلية</span>
                      {notePages.length > 1 && (
                        <span className="tabular-nums"> · صفحة {activePageIndex + 1} من {notePages.length}</span>
                      )}
                      {activePage.confidence !== null && (
                        <span className="tabular-nums"> · دقة التعرف: {activePage.confidence}%</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowEnhancedPreview((v) => !v)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium whitespace-nowrap"
                      >
                        {showEnhancedPreview ? 'عرض الصورة الأصلية' : 'عرض نسخة التباين'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void rotateActivePage()}
                        disabled={ocrRunning}
                        className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="تدوير الصورة 90 درجة"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={removeActivePage}
                        disabled={ocrRunning}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="إزالة هذه الصفحة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Preview Canvas / Image */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden max-h-[380px] flex items-center justify-center">
                    <img
                      src={showEnhancedPreview ? activePage.enhancedUrl : activePage.originalUrl}
                      alt={`معاينة صفحة المذكرة ${activePageIndex + 1}`}
                      className="max-h-[376px] w-auto object-contain"
                    />
                  </div>

                  {/* Page action buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={ocrRunning || extracting}
                      onClick={() => void runTesseractOnPages([activePage], ocrInsertMode, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      <ScanText className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>إعادة قراءة الصفحة (Tesseract)</span>
                    </button>
                    <button
                      type="button"
                      disabled={ocrRunning || extracting}
                      onClick={() => void handleServerAiFallbackForActivePage()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>{extracting ? 'جاري التدقيق...' : 'تدقيق إضافي بالذكاء الاصطناعي'}</span>
                    </button>
                  </div>

                  {/* Multi-page thumbnails */}
                  {notePages.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-1">
                      {notePages.map((page, idx) => (
                        <button
                          key={page.id}
                          type="button"
                          onClick={() => setActivePageIndex(idx)}
                          className={`relative shrink-0 rounded-lg border-2 overflow-hidden w-16 h-20 transition-colors ${
                            idx === activePageIndex
                              ? 'border-[#C89B3C]'
                              : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={page.originalUrl}
                            alt={`صفحة ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-0 inset-x-0 bg-slate-950/75 text-white text-[10px] py-0.5 tabular-nums">
                            {idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal + AI Audit & Question Extraction */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl max-h-[88vh] flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#C89B3C]" />
                <div>
                  <h3 className="text-base font-bold">{previewItem.title}</h3>
                  <p className="text-xs text-slate-500">
                    {previewItem.grade} · {previewItem.subject} · {previewItem.contentType}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={extractingQuestions}
                  onClick={async () => {
                    setExtractingQuestions(true);
                    try {
                      const headers = await getAuthHeader();
                      const resp = await fetch('/api/ai/extract-questions-from-text', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...headers },
                        body: JSON.stringify({
                          rawText: previewItem.extractedText,
                          grade: previewItem.grade,
                          subject: previewItem.subject,
                        }),
                      });
                      const data = await safeParseJsonResponse<{
                        questions?: Array<{
                          type: string;
                          prompt: string;
                          options?: string[];
                          correctAnswer: string;
                          explanation?: string;
                          difficulty?: 'easy' | 'medium' | 'hard';
                          skill?: string;
                          lesson?: string;
                          points?: number;
                        }>;
                        error?: string;
                      }>(resp);
                      if (!resp.ok || !data.questions?.length) {
                        notify('error', formatUserError(data.error, 'لم يتم استخراج أسئلة من النص.'));
                        return;
                      }
                      for (const q of data.questions) {
                        await saveQuestionBankItem({
                          id: makeId('qb'),
                          prompt: q.prompt,
                          type: q.type,
                          options: q.options || [],
                          correctAnswer: q.correctAnswer,
                          explanation: q.explanation || '',
                          grade: previewItem.grade,
                          subject: previewItem.subject,
                          unit: previewItem.unit || '',
                          lesson: q.lesson || previewItem.lesson || previewItem.title,
                          skill: q.skill || 'الفهم والاستيعاب',
                          points: q.points || 1,
                          difficulty: q.difficulty || 'medium',
                          sourceTitle: previewItem.title,
                          createdAt: new Date().toISOString(),
                        });
                      }
                      notify('success', `تم استخراج وحفظ ${data.questions.length} سؤالاً في بنك الأسئلة.`);
                      await onRefresh();
                    } catch {
                      notify('error', 'فشل الاتصال بخدمة استخراج الأسئلة.');
                    } finally {
                      setExtractingQuestions(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{extractingQuestions ? 'جاري الاستخراج...' : 'استخراج أسئلة للبنك'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSpeechRate((r) => (r === 1 ? 1.25 : 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-black tabular-nums"
                >
                  {speechRate}x
                </button>
                <button
                  type="button"
                  onClick={() => toggleSpeakText(`prev_${previewItem.id}`, previewItem.extractedText)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>{speakingId === `prev_${previewItem.id}` ? 'إيقاف الصوت' : 'استماع صوتي'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-4">
              <GoogleAiAuditPanel
                mode={previewItem.contentType === 'مراجعة' ? 'revision' : 'library_note'}
                title={previewItem.title}
                subject={previewItem.subject}
                grade={previewItem.grade}
                text={previewItem.extractedText}
                notify={notify}
                compactLabel="مراجعة المحتوى بمُدقق جوجل واعتماد التصحيح مباشرة"
                onApplyIssueFix={async (issue) => {
                  const updatedText = issue.patchedText
                    ? issue.patchedText
                    : `${previewItem.extractedText}\n\n[ملاحظة وتصحيح معتمد]: ${issue.suggestedFix}`;
                  const updatedItem = { ...previewItem, extractedText: updatedText };
                  await saveLibraryItem(updatedItem);
                  setPreviewItem(updatedItem);
                  await onRefresh();
                }}
              />

              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {previewItem.extractedText}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Warning Modal */}
      <ConfirmModal
        open={Boolean(duplicateTarget)}
        title="تنبيه: مصدر مكرر في المكتبة"
        message={`يوجد مصدر بنفس الاسم "${duplicateTarget?.existing.title}" لنفس الصف والمادة. هل تريد استبدال المصدر الحالي وتحديثه مع الحفاظ على ارتباطاته؟`}
        confirmLabel="تحديث واستبدال المصدر"
        onCancel={() => setDuplicateTarget(null)}
        onConfirm={async () => {
          if (!duplicateTarget) return;
          const updated: LibraryItem = {
            ...duplicateTarget.pending,
            id: duplicateTarget.existing.id,
            createdAt: duplicateTarget.existing.createdAt,
          };
          await saveLibraryItem(updated);
          notify('success', 'تم تحديث المصدر مع الحفاظ على معرفه وارتباطاته.');
          setDuplicateTarget(null);
          closeModal();
          await onRefresh();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="نقل إلى سلة المحذوفات"
        message={`هل تريد حذف "${deleteTarget?.title}" ونقل نسخة إلى سلة المحذوفات لإمكانية الاستعادة؟`}
        confirmLabel="حذف ونقل للسلة"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setTrashItems((prev) => [
            { item: deleteTarget, deletedAt: new Date().toISOString() },
            ...prev.filter((x) => x.item.id !== deleteTarget.id),
          ]);
          await deleteLibraryItemById(deleteTarget.id, deleteTarget.title);
          if (isOwner) {
            void refreshCloudTrash();
          }
          notify('success', 'تم نقل المصدر إلى سلة المحذوفات السحابية والمحلية.');
          setDeleteTarget(null);
          await onRefresh();
        }}
      />

      <SmartLibraryIngestionModal
        open={smartIngestOpen}
        onClose={() => setSmartIngestOpen(false)}
        initialMode={smartIngestMode}
        groups={groups}
        subjects={subjectOptions}
        folders={folders}
        settings={settings}
        diplomaDepartments={diplomaDepartments}
        diplomaCourses={diplomaCourses}
        onSaved={onRefresh}
        onSavedAndCreateExam={(savedItems) => {
          setSmartIngestOpen(false);
          if (onCreateExamFromItems && savedItems.length > 0) {
            onCreateExamFromItems(savedItems);
          } else if (savedItems[0]) {
            onCreateExamFromItem(savedItems[0]);
          }
        }}
        onOpenPosterInStudio={(prefill) => {
          setSmartIngestOpen(false);
          onOpenPosterPrefillInStudio?.(prefill);
        }}
        notify={notify}
      />

      {/* AI Batch Stage Auto-Populator Modal */}
      {autoFillOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => !autoFillBusy && setAutoFillOpen(false)}
        >
          <form
            dir="rtl"
            onSubmit={handleRunAiAutoPopulate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                  <span>جلب وتعبئة المنهج الرسمي عبر بحث Google</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  يبحث عبر Google في المصادر الرسمية لوزارة التربية والتعليم والأزهر الشريف ويجهز دروس المنهج الحقيقية بالملخصات والمفاهيم ويعتمدها في المكتبة ومركز المناهج.
                </p>
              </div>
              <button
                type="button"
                disabled={autoFillBusy}
                onClick={() => setAutoFillOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">النظام التعليمي</label>
                <select
                  value={autoFillSystem}
                  onChange={(e) => setAutoFillSystem(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {CURRICULUM_EDUCATION_SYSTEMS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">العام الدراسي</label>
                <select
                  value={autoFillYear}
                  onChange={(e) => setAutoFillYear(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {DEFAULT_ACADEMIC_YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">المرحلة</label>
                <select
                  value={autoFillStage}
                  onChange={(e) => {
                    const st = e.target.value;
                    setAutoFillStage(st);
                    const found = CURRICULUM_STAGES_TREE.find((x) => x.stage === st);
                    if (found?.grades[0]) setAutoFillGrade(found.grades[0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {CURRICULUM_STAGES_TREE.map((s) => (
                    <option key={s.stage} value={s.stage}>{s.stage}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">الصف الدراسي</label>
                <select
                  value={autoFillGrade}
                  onChange={(e) => setAutoFillGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {(CURRICULUM_STAGES_TREE.find((s) => s.stage === autoFillStage)?.grades || ALL_GRADES).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">المادة الدراسية</label>
                <select
                  value={autoFillSubject}
                  onChange={(e) => setAutoFillSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {Array.from(new Set([...CURRICULUM_SUBJECTS_CATALOG, ...subjectOptions])).map((subj) => (
                    <option key={subj} value={subj}>{subj}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">الفصل الدراسي</label>
                  <select
                    value={autoFillTerm}
                    onChange={(e) => setAutoFillTerm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {CURRICULUM_TERMS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">عدد الدروس</label>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={autoFillCount}
                    onChange={(e) => setAutoFillCount(Number(e.target.value) || 4)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">توجيه إضافي للوحدة أو الموضوع (اختياري)</label>
              <input
                type="text"
                value={autoFillFocus}
                onChange={(e) => setAutoFillFocus(e.target.value)}
                placeholder="مثال: التركيز على دروس الوحدة الأولى والمفاهيم الأساسية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={autoFillBusy}
                onClick={() => setAutoFillOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={autoFillBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 font-extrabold disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{autoFillBusy ? 'جاري البحث عبر Google واستيراد الدروس...' : 'بدء البحث عبر Google وجلب الدروس'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <SmartAutoClassifyModal
        open={autoMergeModalOpen}
        onClose={() => setAutoMergeModalOpen(false)}
        settings={settings}
        libraryItems={items}
        curriculumEntries={curriculumEntries}
        curriculumNotebooks={curriculumNotebooks}
        generatedProducts={generatedProducts}
        classificationPreferences={classificationPreferences}
        onRefresh={onRefresh}
        notify={notify}
      />
    </div>
  );
};
