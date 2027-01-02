import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Atom,
  BookmarkPlus,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileDown,
  Folder,
  Globe,
  GripVertical,
  History,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db, getAuthHeader } from '../lib/firebase';
import { copyTextSafely, formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import {
  ALL_GRADES,
  COGNITIVE_SKILLS,
  DEFAULT_PAPER_DESIGN,
  EXAM_CATEGORIES,
  GRADES_BY_STAGE,
  QUESTION_TYPES,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  type Exam,
  type ExamAnswerKey,
  type ExamTemplate,
  type Group,
  type LessonUnlockRule,
  type LessonWeightConfig,
  type LibraryItem,
  type PaperDesignConfig,
  type PlatformSettings,
  type QuestionBankItem,
  type QuestionItem,
  type SmartWhiteboard,
  type StageType,
  type Student,
  type VideoLesson,
} from '../types';
import {
  deleteExamById,
  deleteExamTemplateById,
  makeId,
  saveExamTemplate,
  saveExamWithSealedAnswerKey,
  saveQuestionBankItem,
} from '../services/platformService';
import type { CurriculumEntry } from '../types/curriculum';
import { DEFAULT_ACADEMIC_YEARS } from '../types/curriculum';
import type { DesignCatalogTemplate } from '../types/designCatalog';
import { ConfirmModal } from './TeacherBrand';
import { PaperDesignStudio } from './PaperDesignStudio';
import { GoogleAiAuditPanel, GoogleWebSearchModal } from './GoogleAIAssistantBar';
import { ThreeLevelExamGeneratorModal } from './ThreeLevelExamGeneratorModal';
import { ExamPaperSolverView } from './ExamPaperSolverView';

export interface DraftQuestion extends QuestionItem {
  correctAnswer: string;
  explanation: string;
}

export interface IncomingExamDraft {
  title: string;
  subject: string;
  grade: string;
  unit?: string;
  lesson?: string;
  questions: DraftQuestion[];
}

interface ExamBuilderViewProps {
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  examTemplates: ExamTemplate[];
  groups: Group[];
  students: Student[];
  settings: PlatformSettings;
  curriculumEntries?: CurriculumEntry[];
  designCatalog?: DesignCatalogTemplate[];
  videoLessons?: VideoLesson[];
  whiteboards?: SmartWhiteboard[];
  preselectedLibraryItem?: LibraryItem | null;
  preselectedLibraryItems?: LibraryItem[] | null;
  onClearPreselectedLibrary?: () => void;
  incomingDraft?: IncomingExamDraft | null;
  onClearIncomingDraft?: () => void;
  initialTab?: 'factory' | 'exams' | 'studio' | 'paper_solver';
  subAction?: string;
  subActionNonce?: number;
  readOnlyDemo?: boolean;
  onOpenExamForStudentsRunner?: (examId: string) => void;
  onOpenExamInPosterStudio?: (exam: Exam) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ExamBuilderView: React.FC<ExamBuilderViewProps> = ({
  libraryItems,
  questionBank,
  exams,
  examTemplates,
  groups,
  students,
  settings,
  curriculumEntries = [],
  designCatalog = [],
  videoLessons = [],
  whiteboards = [],
  preselectedLibraryItem,
  preselectedLibraryItems,
  onClearPreselectedLibrary,
  incomingDraft,
  onClearIncomingDraft,
  initialTab = 'factory',
  subAction,
  subActionNonce,
  readOnlyDemo = false,
  onOpenExamForStudentsRunner,
  onOpenExamInPosterStudio,
  onRefresh,
  notify,
}) => {
  const [subTab, setSubTab] = useState<'factory' | 'exams' | 'studio' | 'paper_solver'>(initialTab);
  const [examsListFilter, setExamsListFilter] = useState<'all' | 'published' | 'answer_keys'>('all');

  // Exam Factory Blueprint State
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState(
    preselectedLibraryItem ? `اختبار على ${preselectedLibraryItem.title}` : ''
  );
  const [examCategory, setExamCategory] = useState<string>('امتحان شهري');
  const [examPurpose, setExamPurpose] = useState<'exam' | 'homework' | 'remedial' | 'practice'>('exam');
  const [stage, setStage] = useState<StageType>(
    (preselectedLibraryItem?.stage as StageType) || 'المرحلة الإعدادية'
  );
  const [grade, setGrade] = useState(
    preselectedLibraryItem?.grade || GRADES_BY_STAGE['المرحلة الإعدادية'][0]
  );
  const [system, setSystem] = useState(preselectedLibraryItem?.system || 'التربية والتعليم');
  const [subject, setSubject] = useState(preselectedLibraryItem?.subject || 'اللغة العربية');
  const [unit, setUnit] = useState(preselectedLibraryItem?.unit || '');
  const [lesson, setLesson] = useState(preselectedLibraryItem?.lesson || '');
  const [academicYear, setAcademicYear] = useState(
    preselectedLibraryItem?.academicYear || settings.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]
  );
  const [curriculumId, setCurriculumId] = useState(preselectedLibraryItem?.curriculumId || '');
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState<string[]>(
    preselectedLibraryItem?.curriculumId ? [preselectedLibraryItem.curriculumId] : []
  );
  const [curriculumVersionId, setCurriculumVersionId] = useState<number | undefined>(
    preselectedLibraryItem?.curriculumVersionId
  );
  const [curriculumSourceIds, setCurriculumSourceIds] = useState<string[]>(
    preselectedLibraryItem?.curriculumSourceIds || []
  );
  const [designTemplateId, setDesignTemplateId] = useState(
    preselectedLibraryItem?.designTemplateId || ''
  );
  const [catalogPaperDesign, setCatalogPaperDesign] = useState<PaperDesignConfig | undefined>(undefined);

  // Multi-lesson weights & skills & difficulty mix
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<string[]>(
    preselectedLibraryItem ? [preselectedLibraryItem.id] : []
  );
  const [lessonWeights, setLessonWeights] = useState<LessonWeightConfig[]>([]);
  const [difficultyMix, setDifficultyMix] = useState<{ easy: number; medium: number; hard: number }>({
    easy: 35,
    medium: 45,
    hard: 20,
  });
  const [targetSkills, setTargetSkills] = useState<string[]>([COGNITIVE_SKILLS[0], COGNITIVE_SKILLS[1]]);
  const [strictSourceOnly, setStrictSourceOnly] = useState(true);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [selectedQTypes, setSelectedQTypes] = useState<string[]>([
    'اختر الإجابة الصحيحة',
    'صح وخطأ',
    'بم تفسر؟',
  ]);
  const [totalMarks, setTotalMarks] = useState<number>(20);
  const [durationMinutes, setDurationMinutes] = useState<number>(settings.defaultExamDuration || 30);
  const [instructions, setInstructions] = useState(
    'اقرأ كل سؤال بعناية قبل اختيار الإجابة. يُمنع مغادرة صفحة الامتحان أو إعادة المحاولة بعد التسليم.'
  );

  const [generating, setGenerating] = useState(false);
  const [lastTokenUsage, setLastTokenUsage] = useState<number | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Publishing Settings + Conditional Progression Locks
  const [publishOnline, setPublishOnline] = useState(false);
  const [targetGroupIds, setTargetGroupIds] = useState<string[]>([]);
  const [targetStudentIds, setTargetStudentIds] = useState<string[]>([]);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [showResultsAfterSubmit, setShowResultsAfterSubmit] = useState(true);
  const [showAnswersToStudents, setShowAnswersToStudents] = useState(false);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [antiCheat, setAntiCheat] = useState(false);
  const [linkedVideoId, setLinkedVideoId] = useState('');
  const [linkedWhiteboardId, setLinkedWhiteboardId] = useState('');
  const [unlockRequirePaid, setUnlockRequirePaid] = useState(false);
  const [unlockVideoId, setUnlockVideoId] = useState('');
  const [unlockVideoMinPct, setUnlockVideoMinPct] = useState(70);
  const [unlockExamId, setUnlockExamId] = useState('');
  const [unlockExamMinPct, setUnlockExamMinPct] = useState(60);
  const [webSearchOpen, setWebSearchOpen] = useState(false);
  const [threeLevelOpen, setThreeLevelOpen] = useState(false);

  // Templates & Studio
  const [templateName, setTemplateName] = useState('');
  const [studioTarget, setStudioTarget] = useState<{
    exam: Exam;
    answers: ExamAnswerKey['answers'];
  } | null>(null);
  const [deleteExamTarget, setDeleteExamTarget] = useState<Exam | null>(null);

  useEffect(() => {
    if (incomingDraft && incomingDraft.questions.length > 0) {
      setEditingExamId(null);
      setExamTitle(incomingDraft.title);
      setSubject(incomingDraft.subject || SUBJECTS[0]);
      setGrade(incomingDraft.grade || GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
      setUnit(incomingDraft.unit || '');
      setLesson(incomingDraft.lesson || '');
      setDraftQuestions(incomingDraft.questions);
      const sumPts = incomingDraft.questions.reduce((acc, q) => acc + (Number(q.points) || 1), 0);
      setTotalMarks(sumPts);
      setQuestionCount(incomingDraft.questions.length);
      setSubTab('factory');
      onClearIncomingDraft?.();
    }
  }, [incomingDraft, onClearIncomingDraft]);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'factory') {
      setSubTab('factory');
    } else if (subAction === 'studio') {
      if (!studioTarget && exams.length > 0) {
        void handleOpenPaperStudio(exams[0]);
      } else {
        setSubTab('studio');
      }
    } else if (subAction === 'exams') {
      setExamsListFilter('all');
      setSubTab('exams');
    } else if (subAction === 'published') {
      setExamsListFilter('published');
      setSubTab('exams');
    } else if (subAction === 'answer_keys') {
      setExamsListFilter('answer_keys');
      setSubTab('exams');
    } else if (subAction === 'paper_solver') {
      setSubTab('paper_solver');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subAction, subActionNonce]);

  const [expandedAtomKey, setExpandedAtomKey] = useState<string | null>(null);
  const [showCrossGradeSources, setShowCrossGradeSources] = useState(false);

  const matchingLibrarySources = useMemo(
    () =>
      libraryItems.filter(
        (item) =>
          item.subject === subject &&
          (showCrossGradeSources ||
            (item.grade === grade && (!item.stage || item.stage === stage)))
      ),
    [libraryItems, subject, grade, stage, showCrossGradeSources]
  );

  const resetScopedSelections = () => {
    setSelectedLibraryIds([]);
    setLessonWeights([]);
    setCurriculumId('');
    setSelectedCurriculumIds([]);
    setCurriculumVersionId(undefined);
    setCurriculumSourceIds([]);
    setShowCrossGradeSources(false);
  };

  interface AtomicLessonNode {
    key: string;
    unit: string;
    lesson: string;
    sources: LibraryItem[];
    sourceIds: string[];
    totalWords: number;
  }

  interface AtomicUnitNode {
    unitLabel: string;
    atoms: AtomicLessonNode[];
    totalSources: number;
  }

  const atomicUnits = useMemo<AtomicUnitNode[]>(() => {
    const basePool = matchingLibrarySources;
    const unitMap = new Map<string, Map<string, LibraryItem[]>>();

    for (const item of basePool) {
      const uName = item.unit?.trim() || 'وحدة عامة / دروس المنهج';
      const lName = item.lesson?.trim() || item.title.trim() || 'درس عام';
      if (!unitMap.has(uName)) {
        unitMap.set(uName, new Map());
      }
      const lessonMap = unitMap.get(uName)!;
      const arr = lessonMap.get(lName) || [];
      arr.push(item);
      lessonMap.set(lName, arr);
    }

    return Array.from(unitMap.entries()).map(([unitLabel, lessonMap]) => {
      const atoms: AtomicLessonNode[] = Array.from(lessonMap.entries()).map(([lessonLabel, sources]) => {
        const totalWords = sources.reduce((acc, s) => {
          const clean = (s.extractedText || '').trim();
          return acc + (clean ? clean.split(/\s+/).length : 0);
        }, 0);
        return {
          key: `${unitLabel}::${lessonLabel}`,
          unit: unitLabel,
          lesson: lessonLabel,
          sources,
          sourceIds: sources.map((s) => s.id),
          totalWords,
        };
      });
      return {
        unitLabel,
        atoms,
        totalSources: atoms.reduce((acc, a) => acc + a.sources.length, 0),
      };
    });
  }, [matchingLibrarySources, libraryItems]);

  const recomputeWeightsFromIds = (nextIds: string[]) => {
    const nextSources = libraryItems.filter((i) => nextIds.includes(i.id));
    if (nextSources.length === 0) {
      setLessonWeights([]);
      return;
    }
    // Group weights by distinct lesson so multi-source lessons get clean aggregated weight
    const grouped = new Map<string, { lesson: string; unit: string; ids: string[] }>();
    for (const src of nextSources) {
      const lName = src.lesson?.trim() || src.title.trim();
      const uName = src.unit?.trim() || '';
      const gKey = `${uName}::${lName}`;
      const cur = grouped.get(gKey) || { lesson: lName, unit: uName, ids: [] };
      cur.ids.push(src.id);
      grouped.set(gKey, cur);
    }
    const groupsList = Array.from(grouped.values());
    const evenWeight = Math.floor(100 / groupsList.length);
    setLessonWeights(
      groupsList.map((g, idx) => ({
        lesson: g.lesson,
        unit: g.unit,
        weightPct:
          idx === groupsList.length - 1 ? 100 - evenWeight * (groupsList.length - 1) : evenWeight,
        libraryIds: g.ids,
      }))
    );

    const uniqueUnits = Array.from(new Set(groupsList.map((g) => g.unit).filter(Boolean)));
    const uniqueLessons = Array.from(new Set(groupsList.map((g) => g.lesson).filter(Boolean)));
    if (uniqueUnits.length > 0) setUnit(uniqueUnits.slice(0, 2).join(' + '));
    if (uniqueLessons.length > 0) setLesson(uniqueLessons.slice(0, 3).join(' + '));
  };

  useEffect(() => {
    const itemsToApply =
      preselectedLibraryItems && preselectedLibraryItems.length > 0
        ? preselectedLibraryItems
        : preselectedLibraryItem
        ? [preselectedLibraryItem]
        : null;

    if (!itemsToApply || itemsToApply.length === 0) return;
    const first = itemsToApply[0];
    setEditingExamId(null);
    if (first.stage) setStage(first.stage as StageType);
    if (first.grade) setGrade(first.grade);
    if (first.system) setSystem(first.system);
    if (first.subject) setSubject(first.subject);
    const ids = itemsToApply.map((i) => i.id);
    setSelectedLibraryIds(ids);
    recomputeWeightsFromIds(ids);
    setAcademicYear(first.academicYear || settings.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]);
    setCurriculumId(first.curriculumId || '');
    setCurriculumVersionId(first.curriculumVersionId);
    setCurriculumSourceIds(first.curriculumSourceIds || []);
    setDesignTemplateId(first.designTemplateId || '');
    setStrictSourceOnly(true);
    const uniqueLessons = Array.from(new Set(itemsToApply.map((i) => i.lesson || i.title).filter(Boolean)));
    setExamTitle(
      uniqueLessons.length === 1
        ? `اختبار على ${uniqueLessons[0]}`
        : `اختبار شامل (${uniqueLessons.length} دروس - ${first.subject})`
    );
    setSubTab('factory');
    onClearPreselectedLibrary?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedLibraryItem, preselectedLibraryItems]);

  const toggleLessonAtom = (atom: AtomicLessonNode) => {
    setSelectedLibraryIds((prev) => {
      const allSelected = atom.sourceIds.every((id) => prev.includes(id));
      const nextIds = allSelected
        ? prev.filter((id) => !atom.sourceIds.includes(id))
        : Array.from(new Set([...prev, ...atom.sourceIds]));
      recomputeWeightsFromIds(nextIds);
      return nextIds;
    });
  };

  const selectAllMatchingAtoms = () => {
    const pool = matchingLibrarySources;
    const nextIds = pool.map((s) => s.id);
    setSelectedLibraryIds(nextIds);
    recomputeWeightsFromIds(nextIds);
  };

  const clearSelectedAtoms = () => {
    setSelectedLibraryIds([]);
    setLessonWeights([]);
  };

  // Sync lesson weights cleanly when teacher checks/unchecks individual library sources
  const toggleLibrarySource = (src: LibraryItem) => {
    setSelectedLibraryIds((prev) => {
      const exists = prev.includes(src.id);
      const nextIds = exists ? prev.filter((x) => x !== src.id) : [...prev, src.id];
      recomputeWeightsFromIds(nextIds);
      return nextIds;
    });
  };

  const toggleQType = (t: string) => {
    if (selectedQTypes.includes(t)) {
      if (selectedQTypes.length === 1) return;
      setSelectedQTypes(selectedQTypes.filter((x) => x !== t));
    } else {
      setSelectedQTypes([...selectedQTypes, t]);
    }
  };

  const toggleSkill = (sk: string) => {
    setTargetSkills((prev) =>
      prev.includes(sk) ? (prev.length > 1 ? prev.filter((x) => x !== sk) : prev) : [...prev, sk]
    );
  };

  const approvedCurriculumEntries = useMemo(
    () =>
      curriculumEntries.filter(
        (c) => c.status === 'معتمد' || c.approvalStatus === 'approved' || c.approvedForOutputs
      ),
    [curriculumEntries]
  );

  const scopedCurriculumEntries = useMemo(
    () =>
      curriculumEntries.filter(
        (c) => c.subject === subject && c.grade === grade && (!c.stage || c.stage === stage)
      ),
    [curriculumEntries, subject, grade, stage]
  );

  const scopedApprovedCurriculumEntries = useMemo(
    () =>
      approvedCurriculumEntries.filter(
        (c) => c.subject === subject && c.grade === grade && (!c.stage || c.stage === stage)
      ),
    [approvedCurriculumEntries, subject, grade, stage]
  );

  const selectedCurriculumEntry = useMemo(
    () => approvedCurriculumEntries.find((c) => c.id === curriculumId) || null,
    [approvedCurriculumEntries, curriculumId]
  );

  const handleSelectApprovedCurriculum = (entryId: string) => {
    setCurriculumId(entryId);
    const entry = approvedCurriculumEntries.find((c) => c.id === entryId);
    if (!entry) {
      setCurriculumVersionId(undefined);
      setCurriculumSourceIds([]);
      return;
    }
    setStage(entry.stage as StageType);
    setGrade(entry.grade);
    setSystem(entry.educationSystem);
    setSubject(entry.subject);
    setUnit(entry.unit);
    setLesson(entry.lesson);
    setAcademicYear(entry.academicYear);
    setCurriculumVersionId(entry.activeVersionNumber);
    setCurriculumSourceIds((entry.sources || []).map((s) => s.id));
    if (!examTitle.trim()) {
      setExamTitle(`${examCategory} — ${entry.lesson} (${entry.grade})`);
    }
  };

  const handleGenerateWithAI = async (overrideStrictSourceOnly?: boolean) => {
    const effectiveStrict = overrideStrictSourceOnly ?? strictSourceOnly;
    const selectedSources = libraryItems.filter((i) => selectedLibraryIds.includes(i.id));
    const libraryBlock = selectedSources.map((s) => `【${s.title}】\n${s.extractedText}`).join('\n\n');
    const combinedCurIds = Array.from(
      new Set([...(curriculumId ? [curriculumId] : []), ...selectedCurriculumIds])
    );
    const chosenCurEntries = curriculumEntries.filter((c) => combinedCurIds.includes(c.id));
    const approvedBlock = chosenCurEntries
      .map(
        (cur) =>
          `【منهج معتمد: ${cur.unit} — ${cur.lesson} (${cur.educationSystem} / ${cur.academicYear})】\n${cur.summary || ''}\n${cur.extractedText || ''}`
      )
      .join('\n\n');
    const combinedText = [approvedBlock, libraryBlock].filter(Boolean).join('\n\n');

    if (effectiveStrict && combinedText.trim().length < 30) {
      notify('error', 'يرجى تحديد مصدر واحد من المكتبة أو درس/وحدة من مركز المناهج لتوليد الأسئلة منه.');
      return;
    }

    setGenerating(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/generate-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          stage,
          grade,
          system,
          subject,
          unit,
          lesson,
          sourceText: combinedText,
          questionCount,
          questionTypes: selectedQTypes,
          totalMarks,
          strictSourceOnly: effectiveStrict,
          difficultyMix,
          targetSkills,
          lessonWeights,
        }),
      });
      const data = await safeParseJsonResponse<{
        questions?: DraftQuestion[];
        totalTokensUsed?: number;
        error?: string;
      }>(resp);
      if (!resp.ok || !data.questions) {
        notify('error', formatUserError(data.error, 'فشل إنشاء الامتحان بالذكاء الاصطناعي.'));
        return;
      }
      setDraftQuestions(data.questions);
      setLastTokenUsage(data.totalTokensUsed || 0);
      if (!examTitle.trim()) {
        setExamTitle(`${examCategory} - ${subject} (${grade})`);
      }
      notify('success', `تم توليد ${data.questions.length} سؤالاً موزوناً ومصنفاً بالمهارات!`);
    } catch {
      notify('error', 'تعذر الاتصال بخدمة الذكاء الاصطناعي على الخادم.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSmartPickFromBank = (unusedOnly = false) => {
    const sourcePool = questionBank.filter((q) => {
      if (q.subject !== subject || q.grade !== grade) return false;
      if (unusedOnly && (q.usageCount || 0) > 0) return false;
      return true;
    });
    if (sourcePool.length === 0) {
      notify(
        'error',
        unusedOnly
          ? `لا توجد أسئلة غير مستخدمة مطابقة لـ (${grade} — ${subject}) حالياً.`
          : `لا توجد أسئلة في بنك الأسئلة مطابقة لـ (${grade} — ${subject}) حالياً.`
      );
      return;
    }
    const chosen = [...sourcePool].sort(() => Math.random() - 0.5).slice(0, questionCount);
    setDraftQuestions(
      chosen.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation || '',
        points: q.points || 1,
        difficulty: q.difficulty,
        skill: q.skill || COGNITIVE_SKILLS[0],
        lesson: q.lesson || lesson,
        unit: q.unit || unit,
      }))
    );
    notify('success', `تم سحب ${chosen.length} سؤالاً من بنك الأسئلة إلى مسودة المصنع.`);
  };

  const handleAddManualDraftQuestion = () => {
    setDraftQuestions((prev) => [
      ...prev,
      {
        id: makeId('q'),
        type: 'أسئلة مقالية',
        prompt: 'سؤال جديد — اضغط للتعديل',
        options: [],
        correctAnswer: 'الإجابة النموذجية',
        explanation: '',
        points: 1,
        difficulty: 'medium',
        skill: targetSkills[0] || COGNITIVE_SKILLS[0],
        lesson: lesson || '',
        unit: unit || '',
      },
    ]);
  };

  const moveQuestion = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= draftQuestions.length || fromIdx === toIdx) return;
    setDraftQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const buildExamObject = (variantLabel = 'A', customId?: string): { exam: Exam; answerKey: ExamAnswerKey['answers'] } => {
    const existing = editingExamId ? exams.find((e) => e.id === editingExamId) : undefined;
    const total = draftQuestions.reduce((acc, q) => acc + (Number(q.points) || 1), 0);
    const examId = customId || editingExamId || makeId('exm');
    const exam: Exam = {
      id: examId,
      title: examTitle.trim(),
      examCategory,
      examPurpose,
      stage,
      grade,
      system,
      subject,
      unit: unit.trim(),
      lesson: lesson.trim(),
      totalMarks: Number(total.toFixed(1)),
      durationMinutes: Number(durationMinutes) || 30,
      questionCount: draftQuestions.length,
      questions: draftQuestions,
      targetGroupIds,
      targetStudentIds,
      startAt,
      endAt,
      maxAttempts: Number(maxAttempts) || 1,
      showResultsAfterSubmit,
      showAnswersToStudents,
      shuffleQuestions,
      antiCheat,
      published: publishOnline,
      instructions: instructions.trim(),
      variantLabel,
      ...(linkedVideoId ? { linkedVideoId } : {}),
      ...(linkedWhiteboardId ? { linkedWhiteboardId } : {}),
      ...((unlockRequirePaid || unlockVideoId || unlockExamId)
        ? {
            unlockRule: {
              requirePaidStatus: unlockRequirePaid,
              ...(unlockVideoId ? { requireVideoId: unlockVideoId, minVideoPercent: unlockVideoMinPct } : {}),
              ...(unlockExamId ? { requireExamId: unlockExamId, minExamPercent: unlockExamMinPct } : {}),
            } satisfies LessonUnlockRule,
          }
        : {}),
      blueprint: {
        lessonWeights,
        difficultyMix,
        targetSkills,
        sourceLibraryIds: selectedLibraryIds,
      },
      paperDesign: catalogPaperDesign || existing?.paperDesign || settings.defaultPaperDesign || DEFAULT_PAPER_DESIGN,
      versions: existing?.versions || [],
      ...(academicYear ? { academicYear } : {}),
      ...(curriculumId ? { curriculumId } : {}),
      ...(curriculumVersionId ? { curriculumVersionId } : {}),
      ...(curriculumSourceIds.length > 0 ? { curriculumSourceIds } : {}),
      ...(designTemplateId ? { designTemplateId } : {}),
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    const answerKey: ExamAnswerKey['answers'] = draftQuestions.map((q) => ({
      id: q.id,
      type: q.type,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      points: Number(q.points) || 1,
      skill: q.skill || COGNITIVE_SKILLS[0],
      lesson: q.lesson || lesson,
      unit: q.unit || unit,
      prompt: q.prompt,
      difficulty: q.difficulty,
    }));

    return { exam, answerKey };
  };

  const handleSaveExam = async (variantLabel = 'A') => {
    if (!examTitle.trim()) {
      notify('error', 'يرجى كتابة اسم الامتحان.');
      return;
    }
    if (draftQuestions.length === 0) {
      notify('error', 'لا توجد أسئلة لحفظ الامتحان.');
      return;
    }
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض والتجربة فقط دون تعديل قاعدة البيانات.');
      return;
    }
    try {
      const { exam, answerKey } = buildExamObject(variantLabel);
      await saveExamWithSealedAnswerKey(exam, answerKey);
      notify('success', `تم حفظ "${exam.title}" وتشفير نموذج الإجابة وتسجيل سجل الإصدار.`);
      setEditingExamId(null);
      await onRefresh();
      setSubTab('exams');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ الامتحان.'));
    }
  };

  const createVariantsABC = async () => {
    if (draftQuestions.length === 0) return;
    const shuffleArr = <T,>(arr: T[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    for (const label of ['A', 'B', 'C']) {
      const shuffled = shuffleArr(draftQuestions).map((q) => ({
        ...q,
        options: q.options && q.options.length > 2 ? shuffleArr(q.options) : q.options,
      }));
      const total = shuffled.reduce((acc, q) => acc + (Number(q.points) || 1), 0);
      const examId = makeId(`exm_${label}`);
      await saveExamWithSealedAnswerKey(
        {
          id: examId,
          title: `${examTitle.trim() || 'امتحان'} — نموذج ${label}`,
          examCategory,
          examPurpose,
          stage,
          grade,
          system,
          subject,
          unit: unit.trim(),
          lesson: lesson.trim(),
          totalMarks: Number(total.toFixed(1)),
          durationMinutes,
          questionCount: shuffled.length,
          questions: shuffled,
          targetGroupIds,
          targetStudentIds,
          maxAttempts,
          showResultsAfterSubmit,
          showAnswersToStudents,
          shuffleQuestions,
          antiCheat,
          published: false,
          instructions,
          variantLabel: label,
          paperDesign: catalogPaperDesign || settings.defaultPaperDesign || DEFAULT_PAPER_DESIGN,
          ...(academicYear ? { academicYear } : {}),
          ...(curriculumId ? { curriculumId } : {}),
          ...(curriculumVersionId ? { curriculumVersionId } : {}),
          ...(curriculumSourceIds.length > 0 ? { curriculumSourceIds } : {}),
          ...(designTemplateId ? { designTemplateId } : {}),
          createdAt: new Date().toISOString(),
        },
        shuffled.map((q) => ({
          id: q.id,
          type: q.type,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          points: q.points,
          skill: q.skill,
          lesson: q.lesson,
          unit: q.unit,
          prompt: q.prompt,
          difficulty: q.difficulty,
        }))
      );
    }
    notify('success', 'تم إنشاء وحفظ 3 نماذج متكافئة (A و B و C) بنجاح.');
    await onRefresh();
    setSubTab('exams');
  };

  const handleSaveDraftToBank = async () => {
    for (const q of draftQuestions) {
      await saveQuestionBankItem({
        id: makeId('qb'),
        prompt: q.prompt,
        type: q.type,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        grade,
        subject,
        unit: q.unit || unit,
        lesson: q.lesson || lesson,
        skill: q.skill || targetSkills[0],
        points: q.points,
        difficulty: q.difficulty,
        sourceTitle: examTitle || 'مصنع الامتحانات',
        ...(academicYear ? { academicYear } : {}),
        ...(curriculumId ? { curriculumId } : {}),
        ...(curriculumVersionId ? { curriculumVersionId } : {}),
        ...(curriculumSourceIds.length > 0 ? { curriculumSourceIds } : {}),
        createdAt: new Date().toISOString(),
      });
    }
    notify('success', `تم حفظ ${draftQuestions.length} سؤالاً في بنك الأسئلة المتطور.`);
    await onRefresh();
  };

  const handleSaveAsTemplate = async () => {
    const name = templateName.trim() || `${examCategory} - ${subject} (${grade})`;
    await saveExamTemplate({
      id: makeId('tpl'),
      name,
      examCategory,
      stage,
      grade,
      system,
      subject,
      questionCount,
      totalMarks,
      durationMinutes,
      questionTypes: selectedQTypes,
      difficultyMix,
      targetSkills,
      instructions,
      paperDesign: settings.defaultPaperDesign || DEFAULT_PAPER_DESIGN,
      createdAt: new Date().toISOString(),
    });
    setTemplateName('');
    notify('success', `تم حفظ قالب الامتحان "${name}" لإعادة استخدامه لاحقاً.`);
    await onRefresh();
  };

  const applyTemplate = (tpl: ExamTemplate) => {
    setExamCategory(tpl.examCategory);
    setStage((tpl.stage as StageType) || 'المرحلة الإعدادية');
    setGrade(tpl.grade);
    setSystem(tpl.system);
    setSubject(tpl.subject);
    setQuestionCount(tpl.questionCount);
    setTotalMarks(tpl.totalMarks);
    setDurationMinutes(tpl.durationMinutes);
    setSelectedQTypes(tpl.questionTypes);
    setDifficultyMix(tpl.difficultyMix);
    setTargetSkills(tpl.targetSkills);
    setInstructions(tpl.instructions);
    notify('info', `تم تحميل إعدادات قالب "${tpl.name}".`);
  };

  const handleOpenPaperStudio = async (exam: Exam) => {
    let answers: ExamAnswerKey['answers'] = [];
    const snap = await getDoc(doc(db, 'examAnswerKeys', exam.id));
    if (snap.exists()) {
      answers = (snap.data() as ExamAnswerKey).answers;
    }
    setStudioTarget({ exam, answers });
    setSubTab('studio');
  };

  const handleOpenDraftStudio = () => {
    if (draftQuestions.length === 0) {
      notify('error', 'أضف أسئلة للمسودة أولاً لفتح استوديو تصميم الورقة.');
      return;
    }
    const { exam, answerKey } = buildExamObject('A', editingExamId || 'draft_preview');
    setStudioTarget({ exam, answers: answerKey });
    setSubTab('studio');
  };

  const handleEditExistingExam = async (ex: Exam) => {
    const snap = await getDoc(doc(db, 'examAnswerKeys', ex.id));
    const ansMap = new Map(
      snap.exists() ? (snap.data() as ExamAnswerKey).answers.map((a) => [a.id, a]) : []
    );
    setEditingExamId(ex.id);
    setExamTitle(ex.title);
    setExamCategory(ex.examCategory || 'امتحان شهري');
    setExamPurpose(ex.examPurpose || 'exam');
    setStage((ex.stage as StageType) || 'المرحلة الإعدادية');
    setGrade(ex.grade);
    setSystem(ex.system || 'التربية والتعليم');
    setSubject(ex.subject);
    setUnit(ex.unit || '');
    setLesson(ex.lesson || '');
    setAcademicYear(ex.academicYear || settings.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[0]);
    setCurriculumId(ex.curriculumId || '');
    setCurriculumVersionId(ex.curriculumVersionId);
    setCurriculumSourceIds(ex.curriculumSourceIds || []);
    setDesignTemplateId(ex.designTemplateId || '');
    setCatalogPaperDesign(ex.paperDesign);
    setDurationMinutes(ex.durationMinutes);
    setTotalMarks(ex.totalMarks);
    setInstructions(ex.instructions || '');
    setPublishOnline(ex.published);
    setTargetGroupIds(ex.targetGroupIds || []);
    setTargetStudentIds(ex.targetStudentIds || []);
    setMaxAttempts(ex.maxAttempts || 1);
    setShowResultsAfterSubmit(ex.showResultsAfterSubmit !== false);
    setShowAnswersToStudents(Boolean(ex.showAnswersToStudents));
    setShuffleQuestions(Boolean(ex.shuffleQuestions));
    setAntiCheat(Boolean(ex.antiCheat));
    setLinkedVideoId(ex.linkedVideoId || '');
    setLinkedWhiteboardId(ex.linkedWhiteboardId || '');
    setUnlockRequirePaid(Boolean(ex.unlockRule?.requirePaidStatus));
    setUnlockVideoId(ex.unlockRule?.requireVideoId || '');
    setUnlockVideoMinPct(ex.unlockRule?.minVideoPercent ?? 70);
    setUnlockExamId(ex.unlockRule?.requireExamId || '');
    setUnlockExamMinPct(ex.unlockRule?.minExamPercent ?? 60);
    setDraftQuestions(
      ex.questions.map((q) => ({
        ...q,
        correctAnswer: ansMap.get(q.id)?.correctAnswer || '',
        explanation: ansMap.get(q.id)?.explanation || '',
      }))
    );
    setSubTab('factory');
    notify('info', `تم تحميل "${ex.title}" للتعديل. كل حفظ يسجل نسخة جديدة في السجل.`);
  };

  const handleExportWord = async (exam: Exam, includeAnswers: boolean, paperDesign?: PaperDesignConfig) => {
    try {
      let mergedQuestions = exam.questions;
      if (includeAnswers) {
        const snap = await getDoc(doc(db, 'examAnswerKeys', exam.id));
        if (snap.exists()) {
          const ansMap = new Map(
            (snap.data() as ExamAnswerKey).answers.map((a) => [a.id, a])
          );
          mergedQuestions = exam.questions.map((q) => ({
            ...q,
            correctAnswer: ansMap.get(q.id)?.correctAnswer || (q as DraftQuestion).correctAnswer || '',
            explanation: ansMap.get(q.id)?.explanation || (q as DraftQuestion).explanation || '',
          }));
        }
      }
      const headers = await getAuthHeader();
      const resp = await fetch('/api/exams/export-docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          exam: { ...exam, questions: mergedQuestions },
          includeAnswers,
          variantLabel: exam.variantLabel || '',
          paperDesign: paperDesign || exam.paperDesign || settings.defaultPaperDesign || DEFAULT_PAPER_DESIGN,
        }),
      });
      if (!resp.ok) {
        notify('error', 'فشل تصدير ملف Word.');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${exam.title}-${includeAnswers ? 'نموذج-الإجابة' : 'الأسئلة'}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', 'تم تصدير ملف Word بالتصميم المختار بنجاح.');
    } catch {
      notify('error', 'حدث خطأ أثناء تصدير Word.');
    }
  };

  const compressQuestionImageFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new window.Image();
        img.onload = () => {
          const maxDim = 900;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          let out = canvas.toDataURL('image/jpeg', 0.78);
          if (out.length > 180_000) {
            out = canvas.toDataURL('image/jpeg', 0.56);
          }
          resolve(out);
        };
        img.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('تعذر تحميل الصورة.'));
      reader.readAsDataURL(file);
    });

  const handleExportDualABAndKeyWord = async (sourceExam?: Exam) => {
    const baseExam = sourceExam || buildExamObject('أ').exam;
    if (!baseExam.questions || baseExam.questions.length === 0) {
      notify('error', 'لا توجد أسئلة لتصدير النماذج.');
      return;
    }
    const shuffleArr = <T,>(arr: T[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const variantA: Exam = {
      ...baseExam,
      title: `${baseExam.title} — نموذج أ`,
      variantLabel: 'أ',
    };
    const variantB: Exam = {
      ...baseExam,
      title: `${baseExam.title} — نموذج ب`,
      variantLabel: 'ب',
      questions: shuffleArr(baseExam.questions).map((q) => ({
        ...q,
        options: q.options && q.options.length > 2 ? shuffleArr(q.options) : q.options,
      })),
    };

    notify('info', 'جاري تصدير نموذج أ ونموذج ب ونموذج الإجابة بصيغة Word...');
    await handleExportWord(variantA, false);
    await handleExportWord(variantB, false);
    await handleExportWord(variantA, true);
  };

  const totalDraftMarks = useMemo(
    () => draftQuestions.reduce((acc, q) => acc + (Number(q.points) || 1), 0),
    [draftQuestions]
  );

  return (
    <div className="space-y-6">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setSubTab('factory')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'factory'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            مصنع الامتحانات الاحترافي
          </button>
          <button
            type="button"
            onClick={() => setSubTab('exams')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'exams'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            الامتحانات المحفوظة ({exams.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (!studioTarget && exams.length > 0) {
                void handleOpenPaperStudio(exams[0]);
              } else {
                setSubTab('studio');
              }
            }}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'studio'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            استوديو تصميم الورقة A4
          </button>
          <button
            type="button"
            onClick={() => setSubTab('paper_solver')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'paper_solver'
                ? 'bg-[#0A192F] text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>حل ورقة من المذكرة</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWebSearchOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Globe className="w-4 h-4 text-[#C89B3C]" />
            <span>بحث جوجل التعليمي</span>
          </button>
          {subTab === 'factory' && draftQuestions.length > 0 && (
            <button
              type="button"
              onClick={handleOpenDraftStudio}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-amber-800 dark:text-amber-300 px-3.5 py-2 text-xs font-bold whitespace-nowrap"
            >
              <LayoutTemplate className="w-4 h-4" />
              <span>معاينة وتصميم المسودة على ورقة A4</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: PRO EXAM FACTORY */}
      {subTab === 'factory' && (
        <div className="space-y-5 no-print">
          {/* Ultra-Simple 1-Step Quick Exam Creator */}
          <div className="rounded-2xl border border-[#C89B3C]/50 bg-gradient-to-l from-[#0A192F] to-[#13294B] text-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                <div>
                  <h3 className="text-sm sm:text-base font-display font-bold text-[#FDE68A]">
                    إنشاء امتحان سريع في خطوة واحدة
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    اختر المرحلة والمادة وعدد الأسئلة ثم اضغط إنشاء فوراً — بدون أسئلة مطوّلة أو تعقيد
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={generating}
                onClick={() => {
                  const hasSource =
                    selectedLibraryIds.length > 0 || Boolean(curriculumId) || selectedCurriculumIds.length > 0;
                  if (!hasSource && strictSourceOnly) {
                    setStrictSourceOnly(false);
                  }
                  void handleGenerateWithAI(hasSource ? strictSourceOnly : false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-5 py-2.5 text-xs font-black hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generating ? 'جاري الإنشاء...' : 'أنشئ الامتحان فوراً'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
              <select
                value={stage}
                onChange={(e) => {
                  const st = e.target.value as StageType;
                  setStage(st);
                  setGrade((GRADES_BY_STAGE[st] || ALL_GRADES)[0]);
                  resetScopedSelections();
                }}
                className="rounded-xl bg-white/10 border border-white/20 text-white px-2.5 py-2 font-bold [&>option]:text-slate-900"
              >
                {Array.from(new Set([...STAGES, ...(settings.stages || [])])).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={grade}
                onChange={(e) => {
                  setGrade(e.target.value);
                  resetScopedSelections();
                }}
                className="rounded-xl bg-white/10 border border-white/20 text-white px-2.5 py-2 font-bold [&>option]:text-slate-900"
              >
                {(GRADES_BY_STAGE[stage] || ALL_GRADES).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  resetScopedSelections();
                }}
                className="rounded-xl bg-white/10 border border-white/20 text-white px-2.5 py-2 font-bold [&>option]:text-slate-900"
              >
                {(settings.subjects && settings.subjects.length > 0 ? settings.subjects : SUBJECTS).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="rounded-xl bg-white/10 border border-white/20 text-white px-2.5 py-2 font-bold tabular-nums [&>option]:text-slate-900"
              >
                {[5, 10, 15, 20].map((cnt) => (
                  <option key={cnt} value={cnt}>{cnt} أسئلة</option>
                ))}
              </select>
              <select
                value={
                  selectedQTypes.length === 1 && selectedQTypes[0] === 'اختر الإجابة الصحيحة'
                    ? 'mcq'
                    : selectedQTypes.length === 1 && selectedQTypes[0] === 'صح وخطأ'
                    ? 'tf'
                    : 'mix'
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === 'mcq') setSelectedQTypes(['اختر الإجابة الصحيحة']);
                  else if (v === 'tf') setSelectedQTypes(['صح وخطأ']);
                  else setSelectedQTypes(['اختر الإجابة الصحيحة', 'صح وخطأ', 'بم تفسر؟']);
                }}
                className="rounded-xl bg-white/10 border border-white/20 text-white px-2.5 py-2 font-bold [&>option]:text-slate-900"
              >
                <option value="mix">متنوع (اختياري + صح وخطأ + مقالي)</option>
                <option value="mcq">اختيار من متعدد فقط</option>
                <option value="tf">صح وخطأ فقط</option>
              </select>
              <select
                value={selectedLibraryIds[0] || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedLibraryIds(id ? [id] : []);
                  if (!id) setStrictSourceOnly(false);
                }}
                className="rounded-xl bg-white/10 border border-white/20 text-white px-2.5 py-2 font-bold [&>option]:text-slate-900"
              >
                <option value="">
                  {matchingLibrarySources.length === 0
                    ? 'لا توجد ملفات أو منهج لهذه المرحلة والصف'
                    : 'بدون ملف محدد (من المنهج المحدد)'}
                </option>
                {matchingLibrarySources.slice(0, 30).map((it) => (
                  <option key={it.id} value={it.id}>{it.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Blueprint Config Column */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                <span>{editingExamId ? 'تعديل امتحان محفوظ' : 'بناء مواصفات الامتحان'}</span>
              </h3>
              {editingExamId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExamId(null);
                    setDraftQuestions([]);
                    setExamTitle('');
                  }}
                  className="text-xs text-red-600 font-semibold"
                >
                  بدء مسودة جديدة
                </button>
              )}
            </div>

            {/* Load or Save Exam Template */}
            {examTemplates.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-2 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300 block">
                  تحميل قالب امتحان جاهز:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {examTemplates.map((tpl) => (
                    <div key={tpl.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => applyTemplate(tpl)}
                        className="font-semibold hover:text-[#C89B3C]"
                      >
                        {tpl.name}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteExamTemplateById(tpl.id);
                          await onRefresh();
                        }}
                        className="text-slate-400 hover:text-red-500"
                        title="حذف القالب"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">اسم الامتحان / الواجب</label>
                <input
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="مثال: اختبار الوحدة الثانية"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">الغرض</label>
                <select
                  value={examPurpose}
                  onChange={(e) => setExamPurpose(e.target.value as typeof examPurpose)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="exam">امتحان رسمي</option>
                  <option value="homework">واجب منزلي</option>
                  <option value="practice">تدريب وتهيئة</option>
                  <option value="remedial">اختبار علاجي</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">تصنيف الامتحان</label>
                <select
                  value={examCategory}
                  onChange={(e) => setExamCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  {Array.from(
                    new Set([...EXAM_CATEGORIES, ...(settings.customExamCategories || [])])
                  ).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">المرحلة</label>
                <select
                  value={stage}
                  onChange={(e) => {
                    const st = e.target.value as StageType;
                    setStage(st);
                    setGrade((GRADES_BY_STAGE[st] || ALL_GRADES)[0]);
                    if (!editingExamId && st === 'الدبلومة التربوية (التربوي)') {
                      setSystem('الدبلومة التربوية');
                      setSubject('التربوي');
                    }
                    resetScopedSelections();
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  {Array.from(new Set([...STAGES, ...(settings.stages || [])])).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">الصف</label>
                <select
                  value={grade}
                  onChange={(e) => {
                    setGrade(e.target.value);
                    resetScopedSelections();
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  {(GRADES_BY_STAGE[stage] || ALL_GRADES).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">المادة والنظام</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      resetScopedSelections();
                    }}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2"
                  >
                    {(settings.subjects && settings.subjects.length > 0 ? settings.subjects : SUBJECTS).map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    value={system}
                    onChange={(e) => setSystem(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2"
                  >
                    {Array.from(new Set([...SYSTEMS, ...(settings.customEducationSystems || [])])).map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {stage === 'الدبلومة التربوية (التربوي)' && (
              <div className="rounded-xl border border-[#C89B3C]/60 bg-[#0A192F] text-white px-3.5 py-2.5 text-xs leading-relaxed">
                <strong className="text-[#D4AF37]">ملحوظة هامة لقسم التربوي:</strong>{' '}
                بنك أسئلة <strong>تطبيقات تكنولوجيا التعلم</strong> الكامل (1,030 سؤالاً فريداً: صح وغلط + اختر + أكمل + بم تفسر + ما النتائج من ص 1–52)، مع امتحان شامل مرتب بدون تكرار وإنفوجرافيك بخط اليد، موجود داخل قائمة{' '}
                <strong>«الدبلومة التربوية (خاص) ← الامتحانات»</strong>.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="الوحدة (أو عدة وحدات)..."
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="text"
                value={lesson}
                onChange={(e) => setLesson(e.target.value)}
                placeholder="الدرس المستهدف..."
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>

            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/15 p-3 space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-emerald-900 dark:text-emerald-300 mb-1">
                    ربط بدرس معتمد من مركز المناهج (خاص بالمرحلة والصف والمادة)
                  </label>
                  <select
                    value={curriculumId}
                    onChange={(e) => handleSelectApprovedCurriculum(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    <option value="">
                      {scopedApprovedCurriculumEntries.length === 0
                        ? 'لا يوجد منهج معتمد لهذه المرحلة والصف والمادة'
                        : 'بدون ربط مباشر (من المكتبة أو الإدخال الحر)'}
                    </option>
                    {scopedApprovedCurriculumEntries.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.academicYear} · {c.educationSystem} · {c.grade} · {c.subject} — {c.lesson} (v{c.activeVersionNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-emerald-900 dark:text-emerald-300 mb-1">
                    السنة الدراسية وقالب الكتالوج الورقي
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2"
                    >
                      {Array.from(new Set([...(settings.academicYears || []), ...DEFAULT_ACADEMIC_YEARS, academicYear].filter(Boolean))).map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                    <select
                      value={designTemplateId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setDesignTemplateId(id);
                        const tpl = designCatalog.find((d) => d.id === id);
                        if (tpl?.paperDesign) {
                          setCatalogPaperDesign(tpl.paperDesign);
                          notify('info', `تم تطبيق قالب التصميم "${tpl.name}" على مسودة الورقة.`);
                        } else {
                          setCatalogPaperDesign(undefined);
                        }
                      }}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2"
                    >
                      <option value="">القالب الافتراضي للمنصة</option>
                      {designCatalog
                        .filter((t) => t.enabled)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.outputType})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>
              {selectedCurriculumEntry && (
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                  تم ربط الدرس المعتمد: {selectedCurriculumEntry.unit} — {selectedCurriculumEntry.lesson} (إصدار v{selectedCurriculumEntry.activeVersionNumber} · {selectedCurriculumEntry.sources?.length || 0} مصدر)
                </p>
              )}

              <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-900/40 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900 dark:text-emerald-300">
                  <span>تحديد متعدد من دروس ووحدات المنهج ({selectedCurriculumIds.length} محدد):</span>
                  {selectedCurriculumIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCurriculumIds([])}
                      className="text-rose-600 hover:underline"
                    >
                      مسح التحديد
                    </button>
                  )}
                </div>
                {scopedCurriculumEntries.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-amber-300/80 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    لا يوجد منهج أو خطة دراسية مسجلة لـ ({stage} · {grade} · {subject}) حالياً.
                  </p>
                ) : (
                  <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {scopedCurriculumEntries
                      .slice(0, 40)
                      .map((c) => {
                        const checked = selectedCurriculumIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className="flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-white/80 dark:bg-slate-900/60 px-2 py-1 text-[11px] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedCurriculumIds((prev) =>
                                  checked ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                                )
                              }
                            />
                            <span className="truncate font-medium">
                              {c.unit} — {c.lesson}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>

            {/* Atomic Curriculum Lesson Selector ("النظام الذري لاختيار الدروس والوحدات") */}
            <div className="rounded-2xl border border-[#C89B3C]/45 bg-amber-50/35 dark:bg-amber-950/10 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Atom className="w-4 h-4 text-[#C89B3C]" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    النظام الذري للدروس ({matchingLibrarySources.length} مصدر متاح للمسار)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={selectAllMatchingAtoms}
                    disabled={matchingLibrarySources.length === 0}
                    className="px-2 py-1 rounded-lg bg-[#0A192F] text-[#D4AF37] font-bold disabled:opacity-40"
                  >
                    تحديد كل الدروس
                  </button>
                  {selectedLibraryIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => recomputeWeightsFromIds(selectedLibraryIds)}
                        className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                      >
                        توزيع % بالتساوي
                      </button>
                      <button
                        type="button"
                        onClick={clearSelectedAtoms}
                        className="px-2 py-1 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 font-semibold"
                      >
                        إلغاء التحديد
                      </button>
                    </>
                  )}
                </div>
              </div>

              {matchingLibrarySources.length === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800/60 font-semibold">
                  <span>لا يوجد منهج أو خطة دراسية أو ملفات خاصة بهذه المرحلة ({stage} · {grade} · {subject}) حالياً.</span>
                  {libraryItems.some((item) => item.subject === subject) && (
                    <button
                      type="button"
                      onClick={() => setShowCrossGradeSources((v) => !v)}
                      className="font-bold text-[#C89B3C] underline"
                    >
                      {showCrossGradeSources ? 'تقييد بالصف فقط' : 'بحث يدوي في باقي صفوف المادة'}
                    </button>
                  )}
                </div>
              )}

              <div className="max-h-72 overflow-y-auto space-y-2.5 pr-0.5">
                {atomicUnits.length === 0 ? (
                  <p className="text-xs text-slate-500 p-3 text-center">
                    {libraryItems.length === 0
                      ? 'المكتبة فارغة حالياً — أضف كتباً أو نصوصاً من المكتبة لتظهر هنا تلقائياً كذرات دروس.'
                      : `لا يوجد منهج أو ملفات مطابقة لـ (${stage} · ${grade} · ${subject}) — لن يتم عرض ملفات من مراحل أو مواد أخرى.`}
                  </p>
                ) : (
                  atomicUnits.map((unitNode) => (
                    <div
                      key={unitNode.unitLabel}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#091426] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Folder className="w-3.5 h-3.5 text-[#C89B3C]" />
                          <span>{unitNode.unitLabel}</span>
                        </span>
                        <span className="text-slate-400 tabular-nums">{unitNode.atoms.length} درس</span>
                      </div>

                      <div className="space-y-1.5">
                        {unitNode.atoms.map((atom) => {
                          const selectedCountInAtom = atom.sourceIds.filter((id) =>
                            selectedLibraryIds.includes(id)
                          ).length;
                          const allSelected =
                            atom.sourceIds.length > 0 && selectedCountInAtom === atom.sourceIds.length;
                          const partialSelected = selectedCountInAtom > 0 && !allSelected;
                          const wItem = lessonWeights.find((w) =>
                            atom.sourceIds.some((id) => w.libraryIds?.includes(id))
                          );
                          const isExpanded = expandedAtomKey === atom.key;

                          return (
                            <div
                              key={atom.key}
                              className={`rounded-xl border transition-colors ${
                                allSelected
                                  ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                                  : partialSelected
                                  ? 'border-[#C89B3C]/60 bg-amber-50/70 dark:bg-amber-950/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 hover:border-[#C89B3C]/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 p-2">
                                <button
                                  type="button"
                                  onClick={() => toggleLessonAtom(atom)}
                                  className="flex-1 flex items-center gap-2 text-right min-w-0"
                                >
                                  <span
                                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                      allSelected
                                        ? 'bg-[#C89B3C] border-[#C89B3C] text-[#0A192F]'
                                        : partialSelected
                                        ? 'bg-[#C89B3C]/30 border-[#C89B3C] text-[#C89B3C]'
                                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800'
                                    }`}
                                  >
                                    {(allSelected || partialSelected) && <Check className="w-3.5 h-3.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold truncate flex items-center gap-1">
                                      <Atom
                                        className={`w-3.5 h-3.5 shrink-0 ${
                                          allSelected ? 'text-[#D4AF37]' : 'text-[#C89B3C]'
                                        }`}
                                      />
                                      <span className="truncate">{atom.lesson}</span>
                                    </p>
                                    <p
                                      className={`text-[10px] tabular-nums ${
                                        allSelected ? 'text-slate-300' : 'text-slate-500'
                                      }`}
                                    >
                                      {atom.sources.length}{' '}
                                      {atom.sources.length === 1 ? 'نص/مصدر' : 'نصوص ومصادر'} ·{' '}
                                      {atom.totalWords.toLocaleString()} كلمة
                                    </p>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {(allSelected || partialSelected) && wItem && (
                                    <div className="flex items-center gap-0.5 tabular-nums text-xs">
                                      <input
                                        type="number"
                                        min={5}
                                        max={100}
                                        value={wItem.weightPct}
                                        onChange={(e) => {
                                          const val = Math.max(5, Math.min(100, Number(e.target.value)));
                                          setLessonWeights((prev) =>
                                            prev.map((w) =>
                                              atom.sourceIds.some((id) => w.libraryIds?.includes(id))
                                                ? { ...w, weightPct: val }
                                                : w
                                            )
                                          );
                                        }}
                                        className="w-11 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-1 py-0.5 text-center text-[11px] font-bold"
                                      />
                                      <span className="text-[11px]">%</span>
                                    </div>
                                  )}
                                  {atom.sources.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedAtomKey(isExpanded ? null : atom.key)}
                                      className={`p-1 rounded-lg ${
                                        allSelected
                                          ? 'hover:bg-white/10 text-slate-200'
                                          : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500'
                                      }`}
                                      title="عرض النصوص المضمنة في هذه الذرة"
                                    >
                                      {isExpanded ? (
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div
                                  className={`px-2.5 pb-2.5 pt-1 border-t space-y-1 ${
                                    allSelected
                                      ? 'border-white/10 text-slate-200'
                                      : 'border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {atom.sources.map((src) => {
                                    const srcChecked = selectedLibraryIds.includes(src.id);
                                    return (
                                      <label
                                        key={src.id}
                                        className="flex items-center justify-between gap-2 text-[11px] cursor-pointer py-0.5"
                                      >
                                        <span className="flex items-center gap-1.5 min-w-0">
                                          <input
                                            type="checkbox"
                                            checked={srcChecked}
                                            onChange={() => toggleLibrarySource(src)}
                                          />
                                          <span className="truncate">{src.title}</span>
                                        </span>
                                        <span className="opacity-70 shrink-0 tabular-nums">
                                          {src.contentType}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Coverage Meter + Strict Policy */}
              <div className="pt-1 border-t border-[#C89B3C]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={strictSourceOnly}
                    onChange={(e) => setStrictSourceOnly(e.target.checked)}
                  />
                  <span>التزام صارم بمحتوى النصوص المحددة</span>
                </label>
                {selectedLibraryIds.length > 0 && (
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    المختار: {lessonWeights.length} درس · {selectedLibraryIds.length} مصدر
                  </span>
                )}
              </div>
            </div>

            {/* Difficulty Distribution % */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
              <span className="font-semibold block">توزيع مستويات الصعوبة (%)</span>
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div>
                  <label className="block text-[11px] text-emerald-700 dark:text-emerald-400">سهل %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={difficultyMix.easy}
                    onChange={(e) => setDifficultyMix({ ...difficultyMix, easy: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-amber-700 dark:text-amber-400">متوسط %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={difficultyMix.medium}
                    onChange={(e) => setDifficultyMix({ ...difficultyMix, medium: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-red-700 dark:text-red-400">صعب %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={difficultyMix.hard}
                    onChange={(e) => setDifficultyMix({ ...difficultyMix, hard: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                  />
                </div>
              </div>
            </div>

            {/* Cognitive Skills */}
            <div>
              <label className="block text-xs font-semibold mb-1.5">المهارات المعرفية المقاسة</label>
              <div className="flex flex-wrap gap-1.5">
                {COGNITIVE_SKILLS.map((sk) => {
                  const active = targetSkills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      onClick={() => toggleSkill(sk)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                        active
                          ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sk}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Count, Marks, Duration */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block font-semibold mb-1">عدد الأسئلة</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Math.min(200, Math.max(1, Number(e.target.value))))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">الدرجة الكلية</label>
                <input
                  type="number"
                  min={1}
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">الزمن (د)</label>
                <input
                  type="number"
                  min={5}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 tabular-nums"
                />
              </div>
            </div>

            {/* Question Types */}
            <div>
              <label className="block text-xs font-semibold mb-1.5">أنواع الأسئلة</label>
              <div className="flex flex-wrap gap-1.5">
                {QUESTION_TYPES.map((t) => {
                  const active = selectedQTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleQType(t)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                        active
                          ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C] font-bold'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateWithAI()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-2.5 text-xs font-bold disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                <span>{generating ? 'جاري البناء الذكي...' : 'توليد بالذكاء الاصطناعي'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSmartPickFromBank(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C] text-amber-800 dark:text-amber-300 py-2.5 text-xs font-bold"
              >
                <Shuffle className="w-4 h-4" />
                <span>سحب غير مستخدمة من البنك</span>
              </button>
              <button
                type="button"
                disabled={selectedLibraryIds.length === 0 && selectedCurriculumIds.length === 0 && !curriculumId}
                onClick={() => setThreeLevelOpen(true)}
                title={selectedLibraryIds.length === 0 && selectedCurriculumIds.length === 0 && !curriculumId ? 'اختر درساً أو مصدراً من النظام الذري أعلاه أولاً' : 'توليد 3 امتحانات متدرجة من المصادر المحددة'}
                className="sm:col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0A192F] to-[#17396B] text-[#FDE68A] border border-[#C89B3C] py-2.5 text-xs font-extrabold disabled:opacity-50"
              >
                <Layers className="w-4 h-4" />
                <span>توليد 3 مستويات تلقائياً دفعة واحدة (تأسيسي / متوسط / متفوقين)</span>
              </button>
            </div>

            {/* Save Template Row */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="اسم القالب للحفظ..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleSaveAsTemplate}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>حفظ كقالب</span>
              </button>
            </div>

            {lastTokenUsage !== null && (
              <p className="text-[11px] text-slate-500 text-center tabular-nums">
                استهلاك التوليد: {lastTokenUsage.toLocaleString('ar-EG')} وحدة (Tokens)
              </p>
            )}
          </div>

          {/* Review, Drag-and-Drop Reorder & Publish Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-display font-bold">
                    ترتيب وتعديل الأسئلة ({draftQuestions.length})
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    مجموع الدرجات الفعلي: {totalDraftMarks} درجة · اسحب السؤال لإعادة ترتيبه
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddManualDraftQuestion}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة سؤال</span>
                  </button>
                  {draftQuestions.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={handleSaveDraftToBank}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                      >
                        <span>حفظ في البنك</span>
                      </button>
                      <button
                        type="button"
                        onClick={createVariantsABC}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] text-amber-800 dark:text-amber-300 px-3 py-1.5 text-xs font-semibold"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>توليد نماذج A / B / C</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExportDualABAndKeyWord()}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-xs font-bold"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>تصدير أ + ب + الإجابة Word</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {draftQuestions.length > 0 && (
                <div className="mb-4">
                  <GoogleAiAuditPanel
                    mode="exam"
                    title={examTitle || 'مسودة الامتحان'}
                    subject={subject}
                    grade={grade}
                    items={draftQuestions.map((q) => ({
                      id: q.id,
                      type: q.type,
                      prompt: q.prompt,
                      options: q.options,
                      correctAnswer: q.correctAnswer,
                      explanation: q.explanation,
                    }))}
                    onApplyIssueFix={(issue) => {
                      setDraftQuestions((prev) =>
                        prev.map((q) =>
                          q.id !== issue.targetId
                            ? q
                            : {
                                ...q,
                                prompt: issue.patchedPrompt || q.prompt,
                                correctAnswer: issue.patchedCorrectAnswer || q.correctAnswer,
                                explanation: issue.patchedExplanation || q.explanation,
                                options: issue.patchedOptions?.length ? issue.patchedOptions : q.options,
                              }
                        )
                      );
                    }}
                    onApplyAllFixes={(issues) => {
                      setDraftQuestions((prev) =>
                        prev.map((q) => {
                          const match = issues.find((i) => i.targetId === q.id);
                          if (!match) return q;
                          return {
                            ...q,
                            prompt: match.patchedPrompt || q.prompt,
                            correctAnswer: match.patchedCorrectAnswer || q.correctAnswer,
                            explanation: match.patchedExplanation || q.explanation,
                            options: match.patchedOptions?.length ? match.patchedOptions : q.options,
                          };
                        })
                      );
                    }}
                    onRestoreOriginal={(origItems) => {
                      if (!origItems) return;
                      const byId = new Map(origItems.map((it) => [it.id, it]));
                      setDraftQuestions((prev) =>
                        prev.map((q) => {
                          const orig = byId.get(q.id);
                          if (!orig) return q;
                          return {
                            ...q,
                            prompt: orig.prompt,
                            options: orig.options || q.options,
                            correctAnswer: orig.correctAnswer ?? q.correctAnswer,
                            explanation: orig.explanation ?? q.explanation,
                          };
                        })
                      );
                    }}
                    notify={notify}
                    compactLabel="فحص مسودة الامتحان بمُدقق جوجل واقتراح التصحيحات"
                  />
                </div>
              )}

              {draftQuestions.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  اختر مصدراً من المكتبة واضغط "توليد بالذكاء الاصطناعي" أو اسحب من بنك الأسئلة.
                </div>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pl-1">
                  {draftQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) moveQuestion(dragIndex, idx);
                        setDragIndex(null);
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs bg-white dark:bg-[#0D1B30]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" />
                          <span className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                            س{idx + 1} · {q.type}
                          </span>
                          <select
                            value={q.difficulty}
                            onChange={(e) => {
                              const d = e.target.value as 'easy' | 'medium' | 'hard';
                              setDraftQuestions((prev) =>
                                prev.map((item) => (item.id === q.id ? { ...item, difficulty: d } : item))
                              );
                            }}
                            className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1.5 py-0.5 text-[11px]"
                          >
                            <option value="easy">سهل</option>
                            <option value="medium">متوسط</option>
                            <option value="hard">صعب</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveQuestion(idx, idx - 1)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                            title="أعلى"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftQuestions.length - 1}
                            onClick={() => moveQuestion(idx, idx + 1)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                            title="أسفل"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <label className="flex items-center gap-1 mr-1">
                            <span>الدرجة:</span>
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={q.points}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftQuestions((prev) =>
                                  prev.map((item) => (item.id === q.id ? { ...item, points: val } : item))
                                );
                              }}
                              className="w-12 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 tabular-nums"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftQuestions((prev) => prev.filter((item) => item.id !== q.id))
                            }
                            className="text-red-600 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftQuestions((prev) =>
                            prev.map((item) => (item.id === q.id ? { ...item, prompt: val } : item))
                          );
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-sm"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={q.lesson || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftQuestions((prev) =>
                              prev.map((item) => (item.id === q.id ? { ...item, lesson: val } : item))
                            );
                          }}
                          placeholder="الدرس المرتبط..."
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1"
                        />
                        <select
                          value={q.skill || COGNITIVE_SKILLS[0]}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftQuestions((prev) =>
                              prev.map((item) => (item.id === q.id ? { ...item, skill: val } : item))
                            );
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1"
                        >
                          {COGNITIVE_SKILLS.map((sk) => (
                            <option key={sk} value={sk}>{sk}</option>
                          ))}
                        </select>
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5">
                          {q.options.map((opt, oIdx) => (
                            <input
                              key={oIdx}
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id
                                      ? {
                                          ...item,
                                          options: item.options.map((o, i) => (i === oIdx ? val : o)),
                                        }
                                      : item
                                  )
                                );
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1"
                            />
                          ))}
                        </div>
                      )}

                      {/* Question Image / Map Attachment */}
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-[#0A192F] dark:text-[#D4AF37]">
                            <ImageIcon className="w-3.5 h-3.5 text-[#C89B3C]" />
                            <span>{q.imageDataUrl ? 'تغيير صورة / خريطة السؤال' : 'إرفاق صورة أو خريطة للسؤال'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const dataUrl = await compressQuestionImageFile(file);
                                  setDraftQuestions((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id ? { ...item, imageDataUrl: dataUrl } : item
                                    )
                                  );
                                } catch {
                                  notify('error', 'تعذر ضغط أو إرفاق الصورة.');
                                }
                              }}
                            />
                          </label>
                          {q.imageDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id
                                      ? { ...item, imageDataUrl: undefined, imageCaption: undefined }
                                      : item
                                  )
                                )
                              }
                              className="text-[11px] text-rose-600 hover:underline"
                            >
                              إزالة الصورة
                            </button>
                          )}
                        </div>
                        {q.imageDataUrl && (
                          <div className="flex flex-col sm:flex-row items-start gap-2">
                            <img
                              src={q.imageDataUrl}
                              alt={q.imageCaption || 'صورة مرفقة بالسؤال'}
                              className="w-28 h-20 object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                            />
                            <input
                              type="text"
                              value={q.imageCaption || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id ? { ...item, imageCaption: val } : item
                                  )
                                );
                              }}
                              placeholder="توضيح أو تعليق أسفل الصورة (اختياري)..."
                              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px]"
                            />
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          الإجابة النموذجية (مشفرة عن الطلاب):
                        </label>
                        <input
                          type="text"
                          value={q.correctAnswer}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftQuestions((prev) =>
                              prev.map((item) =>
                                item.id === q.id ? { ...item, correctAnswer: val } : item
                              )
                            );
                          }}
                          className="mt-1 w-full rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 px-2.5 py-1.5"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Online Publishing Controls */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#C89B3C]" />
                  <span>إعدادات النشر الإلكتروني والاعتماد</span>
                </h4>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishOnline}
                    onChange={(e) => setPublishOnline(e.target.checked)}
                  />
                  <span>نشر للطلاب الآن</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">المحاولات المسموحة</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">تاريخ البداية</label>
                  <input
                    type="datetime-local"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">تاريخ الانتهاء</label>
                  <input
                    type="datetime-local"
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">تخصيص لمجموعات (فارغ = حسب الصف)</label>
                  <select
                    multiple
                    value={targetGroupIds}
                    onChange={(e) =>
                      setTargetGroupIds(Array.from(e.target.selectedOptions, (o) => o.value))
                    }
                    className="w-full h-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">تخصيص لطلاب محددين (اختياري)</label>
                  <select
                    multiple
                    value={targetStudentIds}
                    onChange={(e) =>
                      setTargetStudentIds(Array.from(e.target.selectedOptions, (o) => o.value))
                    }
                    className="w-full h-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5"
                  >
                    {students
                      .filter((s) => !s.isArchived)
                      .map((s) => (
                        <option key={s.id} value={s.id}>{s.fullName}</option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showResultsAfterSubmit}
                    onChange={(e) => setShowResultsAfterSubmit(e.target.checked)}
                  />
                  <span>إظهار الدرجة للطالب بعد التسليم</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAnswersToStudents}
                    onChange={(e) => setShowAnswersToStudents(e.target.checked)}
                  />
                  <span>إظهار الإجابة النموذجية والشرح للطالب بعد التسليم</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                  />
                  <span>خلط ترتيب الأسئلة لكل طالب تلقائياً</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiCheat}
                    onChange={(e) => setAntiCheat(e.target.checked)}
                  />
                  <span>تفعيل مراقبة عدم الغش (رصد مغادرة التبويب)</span>
                </label>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3 text-xs">
                <p className="font-bold text-slate-900 dark:text-white">
                  المسار المشروط (قفل وفتح الامتحان تلقائياً) وربط حصص الشرح
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">فيديو الشرح المرتبط</label>
                    <select
                      value={linkedVideoId}
                      onChange={(e) => setLinkedVideoId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <option value="">بدون فيديو مرتبط</option>
                      {videoLessons.map((v) => (
                        <option key={v.id} value={v.id}>{v.title}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">السبورة الذكية المرتبطة</label>
                    <select
                      value={linkedWhiteboardId}
                      onChange={(e) => setLinkedWhiteboardId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <option value="">بدون سبورة مرتبطة</option>
                      {whiteboards.map((wb) => (
                        <option key={wb.id} value={wb.id}>{wb.title}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-semibold">شرط مشاهدة فيديو قبل فتح الامتحان</label>
                    <div className="flex gap-2">
                      <select
                        value={unlockVideoId}
                        onChange={(e) => setUnlockVideoId(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        <option value="">غير مشروط بفيديو</option>
                        {videoLessons.map((v) => (
                          <option key={v.id} value={v.id}>{v.title}</option>
                        ))}
                      </select>
                      {unlockVideoId && (
                        <input
                          type="number"
                          min={20}
                          max={100}
                          value={unlockVideoMinPct}
                          onChange={(e) => setUnlockVideoMinPct(Number(e.target.value))}
                          className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                          title="أقل نسبة مشاهدة مطلوبة (%)"
                        />
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block font-semibold">شرط اجتياز امتحان سابق قبل الفتح</label>
                    <div className="flex gap-2">
                      <select
                        value={unlockExamId}
                        onChange={(e) => setUnlockExamId(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        <option value="">غير مشروط بامتحان</option>
                        {exams.filter((e) => e.id !== editingExamId).map((ex) => (
                          <option key={ex.id} value={ex.id}>{ex.title}</option>
                        ))}
                      </select>
                      {unlockExamId && (
                        <input
                          type="number"
                          min={20}
                          max={100}
                          value={unlockExamMinPct}
                          onChange={(e) => setUnlockExamMinPct(Number(e.target.value))}
                          className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
                          title="أقل نسبة نجاح مطلوبة (%)"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={unlockRequirePaid}
                    onChange={(e) => setUnlockRequirePaid(e.target.checked)}
                  />
                  <span>قفل الامتحان حتى سداد اشتراك الشهر الحالي</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => handleSaveExam('A')}
                className="w-full rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] text-[#0A192F] py-3 text-sm font-bold"
              >
                {editingExamId ? 'حفظ التعديلات وتسجيل نسخة جديدة' : 'اعتماد وحفظ الامتحان في المنصة'}
              </button>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* TAB 2: SAVED EXAMS, VERSIONS & EXPORTS */}
      {subTab === 'exams' && (
        <div className="space-y-4 no-print">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `كل الامتحانات (${exams.length})` },
                { id: 'published', label: `المنشورة للطلاب (${exams.filter((e) => e.published).length})` },
                { id: 'answer_keys', label: 'نماذج الإجابة والتصدير' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setExamsListFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  examsListFilter === f.id
                    ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {(() => {
            const visibleExams =
              examsListFilter === 'published' ? exams.filter((e) => e.published) : exams;
            return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
          {visibleExams.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-12 text-center text-sm text-slate-400">
              {examsListFilter === 'published' ? 'لا توجد امتحانات منشورة للطلاب حالياً.' : 'لم يتم إنشاء امتحانات بعد.'}
            </div>
          ) : (
            visibleExams.map((ex) => {
              const examUrl = `${window.location.origin}/?exam=${ex.id}`;
              const latestVersion = ex.versions?.[ex.versions.length - 1];
              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-display font-bold">{ex.title}</h3>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          ex.published ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {ex.published ? '● منشور' : '● مسودة / ورقي'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {ex.subject} · {ex.grade} · {ex.questions.length} سؤالاً · {ex.totalMarks} درجة ·{' '}
                      {ex.durationMinutes} دقيقة
                    </p>
                    {latestVersion && (
                      <p className="mt-1.5 text-[11px] text-slate-400 flex items-center gap-1">
                        <History className="w-3 h-3" />
                        <span>
                          إصدار {latestVersion.versionNumber}: {latestVersion.summary} (
                          {latestVersion.editedAt.slice(0, 10)})
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => handleOpenPaperStudio(ex)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 font-semibold"
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>استوديو الورقة A4 / PDF</span>
                    </button>
                    {onOpenExamInPosterStudio && (
                      <button
                        type="button"
                        onClick={() => onOpenExamInPosterStudio(ex)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F]/90 text-[#FDE68A] border border-[#D4AF37]/60 px-2.5 py-1.5 font-bold hover:bg-[#102A43]"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>بوسترات مصوّرة</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExportWord(ex, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Word أسئلة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportWord(ex, true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C] text-[#0A192F] px-2.5 py-1.5 font-bold"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Word إجابة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportDualABAndKeyWord(ex)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] text-amber-800 dark:text-amber-300 px-2.5 py-1.5 font-bold"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>أ + ب + الإجابة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditExistingExam(ex)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                    >
                      <span>تعديل</span>
                    </button>
                    {ex.published && onOpenExamForStudentsRunner && (
                      <button
                        type="button"
                        onClick={() => onOpenExamForStudentsRunner(ex.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1.5 font-bold hover:bg-[#102A43]"
                        title="فتح الامتحان في صفحات الطلاب مباشرة من جهازك والتنقل بينهم بسهولة"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>تشغيل للطلاب من جهازي</span>
                      </button>
                    )}
                    {ex.published && (
                      <button
                        type="button"
                        onClick={async () => {
                          const copied = await copyTextSafely(examUrl);
                          notify(
                            copied ? 'success' : 'info',
                            copied ? 'تم نسخ الرابط الآمن للامتحان.' : 'تعذر النسخ التلقائي في المتصفح.'
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-400 px-2.5 py-1.5 font-semibold"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>رابط</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (readOnlyDemo) {
                          notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
                          return;
                        }
                        setDeleteExamTarget(ex);
                      }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 mr-auto"
                      title="حذف الامتحان"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: EXAM PAPER DESIGN STUDIO */}
      {subTab === 'studio' && (
        studioTarget ? (
          <PaperDesignStudio
            exam={studioTarget.exam}
            answers={studioTarget.answers}
            settings={settings}
            onSaveDesignToExam={async (design) => {
              if (studioTarget.exam.id !== 'draft_preview') {
                await saveExamWithSealedAnswerKey(
                  { ...studioTarget.exam, paperDesign: design },
                  studioTarget.answers
                );
                await onRefresh();
              }
            }}
            onExportWord={(ex, incAns, design) => handleExportWord(ex, incAns, design)}
            onClose={() => setSubTab('exams')}
            notify={notify}
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-12 text-center text-sm text-slate-400">
            أنشئ امتحاناً أو اختر امتحاناً محفوظاً لفتحه في استوديو تصميم الورقة.
          </div>
        )
      )}

      {/* TAB 4: MULTIMODAL EXAM PAPER SOLVER (ALL SCHOOL STAGES) */}
      {subTab === 'paper_solver' && (
        <ExamPaperSolverView
          mode="general"
          libraryItems={libraryItems}
          questionBank={questionBank}
          curriculumEntries={curriculumEntries}
          initialStage={stage}
          initialGrade={grade}
          initialSubject={subject}
          canSaveToBank={!readOnlyDemo}
          onSendToExamFactory={(draft) => {
            setEditingExamId(null);
            setExamTitle(draft.title);
            setSubject(draft.subject || SUBJECTS[0]);
            setGrade(draft.grade || GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
            setDraftQuestions(draft.questions);
            const sumPts = draft.questions.reduce((acc, q) => acc + (Number(q.points) || 1), 0);
            setTotalMarks(sumPts);
            setQuestionCount(draft.questions.length);
            setSubTab('factory');
          }}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      <GoogleWebSearchModal
        open={webSearchOpen}
        onClose={() => setWebSearchOpen(false)}
        defaultGrade={grade}
        defaultSubject={subject}
        onSendTextToExamFactory={async (text, queryTitle) => {
          setGenerating(true);
          try {
            const headers = await getAuthHeader();
            const resp = await fetch('/api/ai/analyze-and-build', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                rawText: text,
                questionCount,
                questionTypes: selectedQTypes,
              }),
            });
            const data = await safeParseJsonResponse<{
              detected?: { title: string; subject: string; grade: string; unit?: string; lesson?: string };
              questions?: DraftQuestion[];
              error?: string;
            }>(resp);
            if (!resp.ok || !data.questions?.length) {
              notify('error', formatUserError(data.error, 'تعذر تحويل نتيجة البحث لأسئلة.'));
              return;
            }
            setExamTitle(data.detected?.title || queryTitle || `امتحان: ${subject}`);
            setUnit(data.detected?.unit || unit);
            setLesson(data.detected?.lesson || lesson);
            setDraftQuestions(data.questions);
            setSubTab('factory');
            notify('success', `تم تحويل نتيجة بحث جوجل إلى ${data.questions.length} سؤالاً في مسودة المصنع!`);
          } catch {
            notify('error', 'فشل تحويل نتيجة البحث إلى أسئلة.');
          } finally {
            setGenerating(false);
          }
        }}
        onRefresh={onRefresh}
        notify={notify}
      />

      <ConfirmModal
        open={Boolean(deleteExamTarget)}
        title="حذف الامتحان"
        message={`هل تريد حذف الامتحان "${deleteExamTarget?.title}" ونموذج إجابته نهائياً؟`}
        confirmLabel="حذف الامتحان"
        danger
        onCancel={() => setDeleteExamTarget(null)}
        onConfirm={async () => {
          if (!deleteExamTarget) return;
          await deleteExamById(deleteExamTarget.id, deleteExamTarget.title);
          notify('success', 'تم حذف الامتحان.');
          setDeleteExamTarget(null);
          await onRefresh();
        }}
      />
      <ThreeLevelExamGeneratorModal
        open={threeLevelOpen}
        onClose={() => setThreeLevelOpen(false)}
        titlePrefix={examTitle.trim() || lesson.trim() || subject}
        stage={stage}
        grade={grade}
        system={system}
        subject={subject}
        unit={unit}
        lesson={lesson}
        sourceText={[
          ...curriculumEntries
            .filter((c) => selectedCurriculumIds.includes(c.id) || c.id === curriculumId)
            .map((c) => `${c.unit} — ${c.lesson}\n${c.summary || ''}\n${c.extractedText || ''}`),
          ...libraryItems
            .filter((item) => selectedLibraryIds.includes(item.id))
            .map((item) => [item.title, item.description, item.extractedText].filter(Boolean).join('\n')),
        ]
          .filter(Boolean)
          .join('\n\n')
          .trim()}
        targetGroupIds={targetGroupIds}
        questionCountPerLevel={Math.min(12, Math.max(4, Math.round(questionCount / 2) || 6))}
        onPublished={onRefresh}
        notify={notify}
      />
    </div>
  );
};
