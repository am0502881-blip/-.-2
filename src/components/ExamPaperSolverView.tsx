import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Database,
  FilePlus2,
  FileSpreadsheet,
  Info,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  type DiplomaBankQuestion,
  type DiplomaCourse,
  type DiplomaExam,
  type DiplomaMcqQuestion,
  type DiplomaQuestionType,
  type DiplomaSource,
  type LibraryItem,
  type QuestionBankItem,
  type StageType,
} from '../types';
import type { CurriculumEntry } from '../types/curriculum';
import {
  extractExamPaperFromImages,
  makeId,
  saveDiplomaBankQuestion,
  saveDiplomaExam,
  saveQuestionBankItem,
  solveExamPaperWithNotes,
  type ExtractedPaperQuestion,
  type SolvedPaperQuestion,
} from '../services/platformService';
import {
  buildPreindexedNoteChunks,
  compressExamImageFile,
  rankBankAndNotesForQuestion,
  type CompressedPaperImage,
  type SearchableBankEntry,
  type SearchableNoteDoc,
} from '../lib/examPaperMatching';
import { copyTextSafely } from '../lib/clipboard';
import { doesDiplomaSourceMatchCourse } from './diploma/diplomaTypes';
import type { DraftQuestion, IncomingExamDraft } from './ExamBuilderView';

type SolverStep = 'upload' | 'review' | 'results';
type ResultFilter = 'all' | 'bank' | 'notes' | 'outside_notes';

const Q_TYPE_LABELS: Record<ExtractedPaperQuestion['questionType'], string> = {
  mcq: 'اختيار من متعدد',
  true_false: 'صح أو خطأ',
  fill_blank: 'أكمل الفراغ',
  short_answer: 'إجابة قصيرة',
  essay: 'سؤال مقالي',
  matching: 'توصيل',
  ordering: 'ترتيب',
};

function mapGeneralQuestionType(t: ExtractedPaperQuestion['questionType']): string {
  switch (t) {
    case 'mcq':
      return 'اختر الإجابة الصحيحة';
    case 'true_false':
      return 'صح أم خطأ';
    case 'fill_blank':
      return 'أكمل';
    case 'short_answer':
      return 'علل / إجابة قصيرة';
    case 'essay':
      return 'سؤال مقالي';
    case 'matching':
      return 'توصيل';
    case 'ordering':
      return 'ترتيب';
    default:
      return 'سؤال مقالي';
  }
}

export interface ExamPaperSolverViewProps {
  mode: 'diploma' | 'general';
  // Diploma data
  diplomaCourses?: DiplomaCourse[];
  diplomaSources?: DiplomaSource[];
  diplomaQuestionBank?: DiplomaBankQuestion[];
  currentUserUid?: string;
  currentUserName?: string;
  canSaveToBank?: boolean;
  onDiplomaBankQuestionsAdded?: (items: DiplomaBankQuestion[]) => void;
  onDiplomaExamCreated?: (exam: DiplomaExam) => void;
  // General (Elementary / Prep / Secondary / KG / Foundation) data
  libraryItems?: LibraryItem[];
  questionBank?: QuestionBankItem[];
  curriculumEntries?: CurriculumEntry[];
  initialStage?: string;
  initialGrade?: string;
  initialSubject?: string;
  onSendToExamFactory?: (draft: IncomingExamDraft) => void;
  onRefresh?: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface PersistedSolverSnapshot {
  step: 'results';
  paperTitle: string;
  subjectLabel: string;
  solvedQuestions: SolvedPaperQuestion[];
  summary: { total: number; fromBank: number; fromNotes: number; outsideNotes: number };
  savedAt: string;
}

export const ExamPaperSolverView: React.FC<ExamPaperSolverViewProps> = ({
  mode,
  diplomaCourses = [],
  diplomaSources = [],
  diplomaQuestionBank = [],
  currentUserUid = '',
  currentUserName = '',
  canSaveToBank = true,
  onDiplomaBankQuestionsAdded,
  onDiplomaExamCreated,
  libraryItems = [],
  questionBank = [],
  curriculumEntries = [],
  initialStage,
  initialGrade,
  initialSubject,
  onSendToExamFactory,
  onRefresh,
  notify,
}) => {
  const storageKey =
    mode === 'diploma'
      ? `mr_aboo_paper_solver_last_diploma_${currentUserUid || 'anon'}`
      : `mr_aboo_paper_solver_last_general_${currentUserUid || 'anon'}`;

  const [step, setStep] = useState<SolverStep>('upload');
  const [images, setImages] = useState<CompressedPaperImage[]>([]);
  const [dragActive, setDragActive] = useState(false);

  // Scope selectors
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [selectedStage, setSelectedStage] = useState<string>(
    initialStage && (STAGES as readonly string[]).includes(initialStage)
      ? initialStage
      : 'المرحلة الإعدادية'
  );
  const [selectedGrade, setSelectedGrade] = useState<string>(initialGrade || 'all');
  const [selectedSubject, setSelectedSubject] = useState<string>(initialSubject || 'all');

  // Preferences requested by user
  const [missingPolicy, setMissingPolicy] = useState<'warn_only' | 'solve_with_badge'>(
    'solve_with_badge'
  );
  const [essayStyle, setEssayStyle] = useState<'concise_points' | 'full_model'>('concise_points');

  // Working state
  const [paperTitle, setPaperTitle] = useState<string>('ورقة امتحان مصوّرة');
  const [extracted, setExtracted] = useState<ExtractedPaperQuestion[]>([]);
  const [solved, setSolved] = useState<SolvedPaperQuestion[]>([]);
  const [summary, setSummary] = useState({ total: 0, fromBank: 0, fromNotes: 0, outsideNotes: 0 });
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');

  // Busy flags
  const [extracting, setExtracting] = useState(false);
  const [solving, setSolving] = useState(false);
  const [addingToBank, setAddingToBank] = useState(false);
  const [creatingExam, setCreatingExam] = useState(false);
  const [addedBankIds, setAddedBankIds] = useState<Set<string>>(new Set());
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore last solved paper snapshot from localStorage if available
  const [savedSnapshot, setSavedSnapshot] = useState<PersistedSolverSnapshot | null>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PersistedSolverSnapshot;
      if (parsed && Array.isArray(parsed.solvedQuestions) && parsed.solvedQuestions.length > 0) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (initialStage && (STAGES as readonly string[]).includes(initialStage)) {
      setSelectedStage(initialStage);
    }
  }, [initialStage]);

  useEffect(() => {
    if (initialGrade) setSelectedGrade(initialGrade);
  }, [initialGrade]);

  useEffect(() => {
    if (initialSubject) setSelectedSubject(initialSubject);
  }, [initialSubject]);

  const availableGrades = useMemo(() => {
    const list = GRADES_BY_STAGE[selectedStage as StageType] || [];
    return list;
  }, [selectedStage]);

  const selectedCourse = useMemo(
    () => (selectedCourseId === 'all' ? null : diplomaCourses.find((c) => c.id === selectedCourseId) || null),
    [selectedCourseId, diplomaCourses]
  );

  // Build searchable bank & note documents matching the active scope
  const { bankEntries, noteDocs, scopeLabel } = useMemo(() => {
    if (mode === 'diploma') {
      const matchingBank = diplomaQuestionBank.filter((q) =>
        selectedCourse ? doesDiplomaSourceMatchCourse({ courseId: q.courseId, courseName: q.courseName }, selectedCourse) : true
      );
      const matchingSources = diplomaSources.filter((s) =>
        selectedCourse ? doesDiplomaSourceMatchCourse({ courseId: s.courseId, courseName: s.courseName }, selectedCourse) : true
      );

      const entries: SearchableBankEntry[] = matchingBank.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        correctAnswer:
          q.correctAnswer ||
          (typeof q.correctIndex === 'number' && Array.isArray(q.options) ? q.options[q.correctIndex] || '' : ''),
        explanation: q.explanation || q.focusTip || '',
        sourceLabel: `بنك أسئلة ${q.courseName || 'التربوي'}`,
        options: q.options,
        questionType: q.questionType,
      }));

      const docs: SearchableNoteDoc[] = matchingSources
        .map((s) => {
          const focusLines = (s.focusPoints || [])
            .map((fp) => `${fp.title}: ${fp.detail}${fp.examTrap ? ` (تنبيه امتحاني: ${fp.examTrap})` : ''}`)
            .join('\n');
          const compLines = (s.comparisons || [])
            .map((c) => `مقارنة ${c.conceptA} و${c.conceptB}: ${c.difference}`)
            .join('\n');
          const text = [s.summary || '', focusLines, compLines, s.extractedText || '']
            .filter(Boolean)
            .join('\n\n');
          return {
            id: s.id,
            title: `${s.title} (${s.courseName || 'التربوي'})`,
            text,
          };
        })
        .filter((d) => d.text.trim().length > 0);

      // Also include course summaries/focus lines derived from question explanations if no separate source text exists
      if (docs.length === 0 && matchingBank.length > 0) {
        const grouped = new Map<string, string[]>();
        matchingBank.forEach((q) => {
          const key = q.courseName || 'التربوي';
          const arr = grouped.get(key) || [];
          const ansText =
            q.correctAnswer ||
            (typeof q.correctIndex === 'number' && Array.isArray(q.options) ? q.options[q.correctIndex] || '' : '');
          arr.push(`${q.prompt} — الإجابة: ${ansText}${q.explanation ? ` (${q.explanation})` : ''}`);
          grouped.set(key, arr);
        });
        grouped.forEach((lines, key) => {
          docs.push({
            id: `bank_notes_${key}`,
            title: `بنك وملاحظات ${key}`,
            text: lines.slice(0, 250).join('\n'),
          });
        });
      }

      return {
        bankEntries: entries,
        noteDocs: docs,
        scopeLabel: selectedCourse ? `التربوي — ${selectedCourse.name}` : 'التربوي — كل المقررات',
      };
    }

    // General school mode (KG / Elementary / Prep / Secondary / Foundation)
    const stageGrades = new Set(GRADES_BY_STAGE[selectedStage as StageType] || []);
    const gradeMatch = (g?: string) => {
      if (!g) return selectedGrade === 'all';
      if (selectedGrade !== 'all') return g === selectedGrade;
      return selectedStage === 'all' || stageGrades.size === 0 || stageGrades.has(g);
    };
    const subjectMatch = (sub?: string) => selectedSubject === 'all' || !sub || sub === selectedSubject;

    const filteredBank = questionBank.filter((q) => gradeMatch(q.grade) && subjectMatch(q.subject));
    const filteredLibs = libraryItems.filter(
      (it) =>
        (selectedStage === 'all' || !it.stage || it.stage === selectedStage || gradeMatch(it.grade)) &&
        gradeMatch(it.grade) &&
        subjectMatch(it.subject)
    );
    const filteredCurr = curriculumEntries.filter(
      (ce) =>
        (selectedStage === 'all' || !ce.stage || ce.stage === selectedStage) &&
        gradeMatch(ce.grade) &&
        subjectMatch(ce.subject)
    );

    const entries: SearchableBankEntry[] = filteredBank.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || '',
      sourceLabel: `بنك أسئلة ${q.subject || ''}${q.grade ? ` · ${q.grade}` : ''}${q.lesson ? ` · ${q.lesson}` : ''}`.trim(),
      options: q.options,
      questionType: q.type,
    }));

    const docs: SearchableNoteDoc[] = [];
    for (const it of filteredLibs) {
      const text = [it.description || '', it.extractedText || ''].filter(Boolean).join('\n\n');
      if (text.trim()) {
        docs.push({
          id: it.id,
          title: `${it.title}${it.grade ? ` (${it.grade})` : ''}`,
          text,
        });
      }
    }
    for (const ce of filteredCurr) {
      const text = [
        ce.summary || '',
        (ce.objectives || []).join(' · '),
        (ce.keyConcepts || []).join(' · '),
        ce.extractedText || '',
      ]
        .filter(Boolean)
        .join('\n\n');
      if (text.trim()) {
        docs.push({
          id: ce.id,
          title: `منهج: ${ce.lesson || ce.unit} — ${ce.subject}`,
          text,
        });
      }
    }

    const labelParts = [
      selectedStage !== 'all' ? selectedStage : 'كل المراحل',
      selectedGrade !== 'all' ? selectedGrade : '',
      selectedSubject !== 'all' ? selectedSubject : 'كل المواد',
    ].filter(Boolean);

    return {
      bankEntries: entries,
      noteDocs: docs,
      scopeLabel: labelParts.join(' · '),
    };
  }, [
    mode,
    diplomaQuestionBank,
    diplomaSources,
    selectedCourse,
    questionBank,
    libraryItems,
    curriculumEntries,
    selectedStage,
    selectedGrade,
    selectedSubject,
  ]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      notify('error', 'يرجى اختيار ملفات صور (JPG أو PNG أو WebP).');
      return;
    }
    const remaining = Math.max(0, 6 - images.length);
    if (remaining === 0) {
      notify('info', 'الحد الأقصى هو 6 صفحات لكل ورقة امتحان.');
      return;
    }
    const toProcess = files.slice(0, remaining);
    try {
      const compressed = await Promise.all(toProcess.map((f) => compressExamImageFile(f)));
      setImages((prev) => [...prev, ...compressed]);
      notify('success', `تمت إضافة ${compressed.length} صورة جاهزة للقراءة.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تحميل الصور.');
    }
  };

  const handleExtractQuestions = async () => {
    if (images.length === 0) {
      notify('error', 'صوّر أو ارفع صورة واحدة على الأقل لورقة الامتحان.');
      return;
    }
    setExtracting(true);
    try {
      const res = await extractExamPaperFromImages({
        scope: mode,
        stage: mode === 'general' ? selectedStage : undefined,
        grade: mode === 'general' && selectedGrade !== 'all' ? selectedGrade : undefined,
        subject: mode === 'general' && selectedSubject !== 'all' ? selectedSubject : undefined,
        courseName: mode === 'diploma' ? selectedCourse?.name || 'التربوي' : undefined,
        images: images.map((im) => ({ base64: im.base64, mimeType: im.mimeType })),
      });
      if (res.questions.length === 0) {
        notify('info', 'لم يتم العثور على أسئلة واضحة في الصورة. جرّب صورة أوضح وإضاءة أفضل.');
        return;
      }
      if (res.detectedTitle) {
        setPaperTitle(res.detectedTitle);
      } else {
        setPaperTitle(`ورقة امتحان — ${scopeLabel}`);
      }
      setExtracted(res.questions);
      setStep('review');
      notify('success', `تم استخراج ${res.questions.length} سؤالاً من ${res.pagesCount} صفحة — راجعها قبل الحل.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر قراءة الأسئلة من الصور.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSolveExtracted = async () => {
    const cleanQuestions = extracted.filter((q) => q.prompt.trim().length > 0);
    if (cleanQuestions.length === 0) {
      notify('error', 'أضف سؤالاً واحداً على الأقل قبل بدء الحل.');
      return;
    }
    setSolving(true);
    try {
      const noteChunks = buildPreindexedNoteChunks(noteDocs);
      const enrichedPayload = cleanQuestions.map((q) => {
        const ranked = rankBankAndNotesForQuestion(q.prompt, q.options || [], bankEntries, noteChunks);
        return {
          id: q.id,
          label: q.label,
          questionType: q.questionType,
          prompt: q.prompt.trim(),
          options: q.questionType === 'true_false' ? ['صح', 'خطأ'] : q.options || [],
          bankCandidates: ranked.bankCandidates,
          noteExcerpts: ranked.noteExcerpts.map(({ sourceTitle, snippet }) => ({
            sourceTitle,
            snippet,
          })),
        };
      });

      const res = await solveExamPaperWithNotes({
        scope: mode,
        subjectLabel: scopeLabel,
        missingPolicy,
        essayStyle,
        questions: enrichedPayload,
      });

      setSolved(res.results);
      setSummary(res.summary);
      setResultFilter('all');
      setAddedBankIds(new Set());
      setStep('results');

      const snap: PersistedSolverSnapshot = {
        step: 'results',
        paperTitle,
        subjectLabel: scopeLabel,
        solvedQuestions: res.results,
        summary: res.summary,
        savedAt: new Date().toISOString(),
      };
      setSavedSnapshot(snap);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(snap));
      } catch {
        // ignore storage quota
      }

      notify(
        'success',
        `تم حل ${res.summary.total} سؤالاً: ${res.summary.fromBank} من بنك الأسئلة · ${res.summary.fromNotes} من المذكرة · ${res.summary.outsideNotes} خارج المذكرة.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حل ورقة الامتحان من المذكرة.');
    } finally {
      setSolving(false);
    }
  };

  const handleAddNewQuestionsToBank = async () => {
    const candidates = solved.filter(
      (q) =>
        q.sourceType !== 'bank' &&
        !addedBankIds.has(q.id) &&
        q.answer.trim() &&
        !q.answer.startsWith('غير موجود نصاً')
    );
    if (candidates.length === 0) {
      notify('info', 'كل الأسئلة المحلولة موجودة بالفعل في بنك الأسئلة أو غير محلولة بعد.');
      return;
    }
    setAddingToBank(true);
    try {
      const now = new Date().toISOString();
      if (mode === 'diploma') {
        const savedList: DiplomaBankQuestion[] = [];
        for (const q of candidates) {
          const validType: DiplomaQuestionType = q.questionType || 'short_answer';
          const docQ: DiplomaBankQuestion = {
            id: makeId('dbkq'),
            courseId: selectedCourse?.id,
            courseName: selectedCourse?.name || 'عام',
            questionType: validType,
            prompt: q.prompt,
            options:
              validType === 'true_false'
                ? ['صح', 'خطأ']
                : q.options.length > 0
                ? q.options
                : undefined,
            correctIndex: q.correctIndex >= 0 ? q.correctIndex : undefined,
            correctAnswer: q.answer,
            explanation: [
              q.explanation,
              q.sourceTitle ? `المصدر: ${q.sourceTitle}` : '',
            ]
              .filter(Boolean)
              .join(' — '),
            focusTip: q.evidenceQuote || undefined,
            difficulty: 'medium',
            marks: 1,
            approvalStatus: 'approved',
            createdByUid: currentUserUid,
            createdByName: currentUserName,
            createdAt: now,
            updatedAt: now,
          };
          const saved = await saveDiplomaBankQuestion(docQ);
          savedList.push(saved);
        }
        onDiplomaBankQuestionsAdded?.(savedList);
        setAddedBankIds((prev) => new Set([...prev, ...candidates.map((c) => c.id)]));
        notify('success', `تمت إضافة ${savedList.length} سؤالاً جديداً إلى بنك أسئلة الدبلومة التربوية.`);
      } else {
        const targetGrade =
          selectedGrade !== 'all'
            ? selectedGrade
            : GRADES_BY_STAGE[selectedStage as StageType]?.[0] || 'الصف الأول الإعدادي';
        const targetSubject = selectedSubject !== 'all' ? selectedSubject : SUBJECTS[0];
        let count = 0;
        for (const q of candidates) {
          const bankItem: QuestionBankItem = {
            id: makeId('qb'),
            type: mapGeneralQuestionType(q.questionType),
            prompt: q.prompt,
            options: q.questionType === 'true_false' ? ['صح', 'خطأ'] : q.options,
            correctAnswer: q.answer,
            explanation: q.explanation,
            points: q.questionType === 'essay' ? 3 : q.questionType === 'short_answer' ? 2 : 1,
            difficulty: 'medium',
            grade: targetGrade,
            subject: targetSubject,
            sourceTitle: paperTitle,
            isApproved: true,
            createdAt: now,
          };
          await saveQuestionBankItem(bankItem);
          count += 1;
        }
        await onRefresh?.();
        setAddedBankIds((prev) => new Set([...prev, ...candidates.map((c) => c.id)]));
        notify('success', `تمت إضافة ${count} سؤالاً جديداً إلى بنك الأسئلة (${targetGrade} · ${targetSubject}).`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر إضافة الأسئلة إلى بنك الأسئلة.');
    } finally {
      setAddingToBank(false);
    }
  };

  const handleConvertToInteractiveExam = async () => {
    if (solved.length === 0) return;
    if (mode === 'diploma') {
      setCreatingExam(true);
      try {
        const now = new Date().toISOString();
        const mcqQuestions: DiplomaMcqQuestion[] = solved.map((q, idx) => {
          const qType = q.questionType || 'short_answer';
          const opts =
            qType === 'true_false'
              ? ['صح', 'خطأ']
              : qType === 'mcq' && q.options.length >= 2
              ? q.options
              : [];
          const cIdx = opts.length > 0 ? Math.max(0, Math.min(opts.length - 1, q.correctIndex)) : 0;
          return {
            id: `psq_${Date.now()}_${idx}`,
            questionType: qType,
            prompt: q.prompt,
            options: opts,
            correctIndex: cIdx,
            correctAnswer: q.answer || opts[cIdx] || '',
            explanation: q.explanation || '',
            focusTip: q.evidenceQuote || (q.sourceTitle ? `المصدر: ${q.sourceTitle}` : ''),
            courseName: selectedCourse?.name || 'التربوي',
            marks: qType === 'essay' ? 3 : qType === 'short_answer' ? 2 : 1,
          };
        });
        const newExam: DiplomaExam = {
          id: makeId('dexm_ps'),
          title: `تدريب من ورقة مصوّرة: ${paperTitle}`.slice(0, 180),
          courseId: selectedCourse?.id,
          courseName: selectedCourse?.name || 'التربوي',
          durationMinutes: Math.max(10, Math.min(90, Math.ceil(mcqQuestions.length * 1.5))),
          questions: mcqQuestions,
          includesMistakesCount: 0,
          mode: 'standard',
          examOrigin: 'student_self',
          examKind: 'practice',
          isPrivate: true,
          publishedToDept: false,
          totalMarks: mcqQuestions.reduce((acc, item) => acc + (item.marks || 1), 0),
          answerRevealPolicy: 'immediate',
          createdByUid: currentUserUid,
          createdByName: currentUserName,
          createdAt: now,
          updatedAt: now,
        };
        await saveDiplomaExam(newExam);
        onDiplomaExamCreated?.(newExam);
        notify('success', 'تم تحويل الورقة إلى امتحان تفاعلي جاهز للحل بالتايمر.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'تعذر تحويل الورقة إلى امتحان تفاعلي.');
      } finally {
        setCreatingExam(false);
      }
      return;
    }

    // General school mode -> load directly into ExamBuilderView factory draft
    if (onSendToExamFactory) {
      const targetGrade =
        selectedGrade !== 'all'
          ? selectedGrade
          : GRADES_BY_STAGE[selectedStage as StageType]?.[0] || 'الصف الأول الإعدادي';
      const targetSubject = selectedSubject !== 'all' ? selectedSubject : SUBJECTS[0];
      const draftQs: DraftQuestion[] = solved.map((q, idx) => ({
        id: `psg_${Date.now()}_${idx}`,
        type: mapGeneralQuestionType(q.questionType),
        prompt: q.prompt,
        options: q.questionType === 'true_false' ? ['صح', 'خطأ'] : q.options,
        correctAnswer: q.answer,
        explanation: q.explanation,
        points: q.questionType === 'essay' ? 3 : q.questionType === 'short_answer' ? 2 : 1,
        difficulty: 'medium',
      }));
      onSendToExamFactory({
        title: `نموذج من ورقة مصوّرة: ${paperTitle}`.slice(0, 140),
        subject: targetSubject,
        grade: targetGrade,
        questions: draftQs,
      });
      notify('success', 'تم نقل الورقة إلى مصنع الامتحانات كمسودة تفاعلية جاهزة للحفظ والنشر والطباعة.');
    }
  };

  const handleCopyAnswerKey = async () => {
    const lines = [
      `نموذج الإجابة الموثّق — ${paperTitle}`,
      `النطاق: ${scopeLabel}`,
      `الإجمالي: ${summary.total} | من بنك الأسئلة: ${summary.fromBank} | من المذكرة: ${summary.fromNotes} | خارج المذكرة: ${summary.outsideNotes}`,
      '────────────────────────',
      ...solved.map((q) => {
        const srcTag =
          q.sourceType === 'bank'
            ? `[بنك الأسئلة${q.sourceTitle ? `: ${q.sourceTitle}` : ''}]`
            : q.sourceType === 'notes'
            ? `[من المذكرة${q.sourceTitle ? `: ${q.sourceTitle}` : ''}]`
            : '[خارج المذكرة]';
        return [
          `س${q.label}: ${q.prompt}`,
          `الإجابة: ${q.answer} ${srcTag}`,
          q.evidenceQuote ? `الدليل: "${q.evidenceQuote}"` : '',
          q.explanation ? `التوضيح: ${q.explanation}` : '',
          '',
        ]
          .filter(Boolean)
          .join('\n');
      }),
    ].join('\n');
    const ok = await copyTextSafely(lines);
    if (ok) {
      notify('success', 'تم نسخ نموذج الإجابة الموثّق بالكامل.');
    } else {
      notify('error', 'تعذر النسخ التلقائي، استخدم زر الطباعة بدلاً منه.');
    }
  };

  const filteredSolved = useMemo(() => {
    if (resultFilter === 'all') return solved;
    return solved.filter((r) => r.sourceType === resultFilter);
  }, [solved, resultFilter]);

  const unbankedCount = useMemo(
    () =>
      solved.filter(
        (q) =>
          q.sourceType !== 'bank' &&
          !addedBankIds.has(q.id) &&
          q.answer.trim() &&
          !q.answer.startsWith('غير موجود نصاً')
      ).length,
    [solved, addedBankIds]
  );

  const resetToUpload = () => {
    setStep('upload');
    setImages([]);
    setExtracted([]);
    setSolved([]);
    setSummary({ total: 0, fromBank: 0, fromNotes: 0, outsideNotes: 0 });
    setAddedBankIds(new Set());
  };

  const updateExtracted = (id: string, patch: Partial<ExtractedPaperQuestion>) => {
    setExtracted((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const moveImage = (index: number, delta: -1 | 1) => {
    setImages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  return (
    <div dir="rtl" className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-[#0A192F] text-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[#D4AF37] text-xs font-bold">
              <Camera className="w-4 h-4" />
              <span>
                {mode === 'diploma'
                  ? 'حل ورقة الامتحان من المذكرة — قسم التربوي'
                  : 'حل ورقة الامتحان من المذكرة — جميع المراحل الدراسية'}
              </span>
            </div>
            <h2 className="text-xl font-bold">صوّر ورقة الامتحان وحلّها من مذكرتك وبنك الأسئلة</h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              ارفع صورة أو عدة صفحات من الامتحان؛ يقرأ النظام الأسئلة للمراجعة السريعة، ثم يبحث في{' '}
              <span className="text-[#D4AF37] font-semibold">بنك الأسئلة أولاً</span> ثم{' '}
              <span className="text-[#D4AF37] font-semibold">المذكرات والمناهج المرفوعة</span> مع توثيق مصدر كل إجابة بوضوح.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {step === 'upload' && savedSnapshot && (
              <button
                type="button"
                onClick={() => {
                  setPaperTitle(savedSnapshot.paperTitle);
                  setSolved(savedSnapshot.solvedQuestions);
                  setSummary(savedSnapshot.summary);
                  setStep('results');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-[#D4AF37]"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>عرض آخر ورقة محلولة ({savedSnapshot.summary.total})</span>
              </button>
            )}
            {step !== 'upload' && (
              <button
                type="button"
                onClick={resetToUpload}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ورقة جديدة</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean 3-Step Indicator */}
        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-3 gap-2 text-xs">
          {[
            { id: 'upload' as SolverStep, num: '1', label: 'اختيار المادة وتصوير الورقة' },
            { id: 'review' as SolverStep, num: '2', label: 'مراجعة الأسئلة المستخرجة' },
            { id: 'results' as SolverStep, num: '3', label: 'نموذج الإجابة الموثّق' },
          ].map((st) => {
            const active = step === st.id;
            const passed =
              (st.id === 'upload' && (step === 'review' || step === 'results')) ||
              (st.id === 'review' && step === 'results');
            return (
              <div
                key={st.id}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 border transition-colors ${
                  active
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] font-bold'
                    : passed
                    ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200 font-semibold'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] border border-current shrink-0 tabular-nums">
                  {passed ? <Check className="w-3 h-3" /> : st.num}
                </span>
                <span className="truncate">{st.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 1: Scope + Upload Photos + Preferences */}
      {step === 'upload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Upload & Camera Zone */}
          <div className="lg:col-span-7 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleFilesSelected(e.dataTransfer.files);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? 'border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/20'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30]'
              }`}
            >
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center mb-3">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                صوّر ورقة الامتحان أو اسحب الصور هنا
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                يمكنك رفع حتى <strong className="tabular-nums">6</strong> صفحات معاً لنفس الامتحان (JPG / PNG / WebP) — تتم تهيئة الصور تلقائياً لسرعة القراءة.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#13294B] text-[#D4AF37] px-4 py-2.5 text-sm font-bold"
                >
                  <Camera className="w-4 h-4" />
                  <span>التقاط بالكاميرا</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-sm font-bold"
                >
                  <Upload className="w-4 h-4" />
                  <span>رفع صور من الجهاز</span>
                </button>
              </div>
            </div>

            {/* Uploaded Thumbnails */}
            {images.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>الصفحات المرفوعة ({images.length}/6)</span>
                  <button
                    type="button"
                    onClick={() => setImages([])}
                    className="text-rose-600 hover:underline font-semibold"
                  >
                    حذف الكل
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {images.map((im, idx) => (
                    <div
                      key={im.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-900"
                    >
                      <div className="relative aspect-[3/4] bg-slate-100 dark:bg-slate-800">
                        <img
                          src={im.previewUrl}
                          alt={`صفحة ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 right-2 rounded-lg bg-[#0A192F]/90 text-[#D4AF37] px-2 py-0.5 text-[11px] font-bold tabular-nums">
                          صفحة {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((x) => x.id !== im.id))}
                          className="absolute top-2 left-2 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center hover:bg-rose-700"
                          title="حذف الصورة"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between px-2 py-1.5 text-[11px] text-slate-500">
                        <span className="tabular-nums">{Math.round(im.sizeBytes / 1024)} KB</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveImage(idx, -1)}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                            title="تقديم الصفحة"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === images.length - 1}
                            onClick={() => moveImage(idx, 1)}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                            title="تأخير الصفحة"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Scope & Grounding Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-[#C89B3C]" />
                <span>نطاق المذكرة وبنك الأسئلة للبحث</span>
              </h3>

              {mode === 'diploma' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    مادة التربوي
                  </label>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="all">كل مواد الدبلومة التربوية</option>
                    {diplomaCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      المرحلة الدراسية
                    </label>
                    <select
                      value={selectedStage}
                      onChange={(e) => {
                        setSelectedStage(e.target.value);
                        setSelectedGrade('all');
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      <option value="all">كل المراحل الدراسية</option>
                      {STAGES.filter((st) => st !== 'الدبلومة التربوية (التربوي)').map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        الصف الدراسي
                      </label>
                      <select
                        value={selectedGrade}
                        onChange={(e) => setSelectedGrade(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        <option value="all">كل صفوف المرحلة</option>
                        {availableGrades.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        المادة
                      </label>
                      <select
                        value={selectedSubject}
                        onChange={(e) => setSelectedSubject(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        <option value="all">كل المواد</option>
                        {SUBJECTS.filter((s) => s !== 'التربوي').map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Count of Searchable Grounding Data */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500">أسئلة البنك الجاهزة</p>
                  <p className="text-lg font-bold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                    {bankEntries.length}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500">المذكرات والمصادر</p>
                  <p className="text-lg font-bold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                    {noteDocs.length}
                  </p>
                </div>
              </div>

              {bankEntries.length === 0 && noteDocs.length === 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    لا توجد مذكرات أو أسئلة بنك مضافة لهذا النطاق حالياً. يمكنك المتابعة وسيتم تمييز الأسئلة كإجابات استرشادية خارج المذكرة (أو اختر نطاقاً آخر).
                  </span>
                </div>
              )}

              {/* Missing Question Policy */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  إذا كان السؤال غير موجود نصاً في المذكرة:
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setMissingPolicy('solve_with_badge')}
                    className={`text-right rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      missingPolicy === 'solve_with_badge'
                        ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-[#D4AF37]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    حلّه تلقائياً مع وضع علامة «خارج المذكرة»
                  </button>
                  <button
                    type="button"
                    onClick={() => setMissingPolicy('warn_only')}
                    className={`text-right rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      missingPolicy === 'warn_only'
                        ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-[#D4AF37]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    تنبيه فقط أنه «غير موجود في المذكرة»
                  </button>
                </div>
              </div>

              {/* Essay Style */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  شكل الإجابة في الأسئلة المقالية والقصيرة:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEssayStyle('concise_points')}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                      essayStyle === 'concise_points'
                        ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-[#D4AF37]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    نقاط تصحيح مختصرة
                  </button>
                  <button
                    type="button"
                    onClick={() => setEssayStyle('full_model')}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                      essayStyle === 'full_model'
                        ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-[#D4AF37]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    إجابة نموذجية كاملة
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={extracting || images.length === 0}
                onClick={() => void handleExtractQuestions()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] disabled:opacity-50 text-[#0A192F] py-3 text-sm font-bold shadow-sm"
              >
                {extracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري قراءة الأسئلة من الصور...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>قراءة واستخراج الأسئلة من الورقة</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Review Extracted Questions Before Solving */}
      {step === 'review' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px] space-y-1">
              <label className="text-[11px] font-semibold text-slate-500">عنوان ورقة الامتحان</label>
              <input
                type="text"
                value={paperTitle}
                onChange={(e) => setPaperTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm font-bold"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setExtracted((prev) => [
                    ...prev,
                    {
                      id: `manual_${Date.now()}`,
                      label: `${prev.length + 1}`,
                      questionType: 'short_answer',
                      prompt: '',
                      options: [],
                      needsReview: false,
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة سؤال يدوياً</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold"
              >
                <ArrowRight className="w-4 h-4" />
                <span>الرجوع للصور</span>
              </button>
              <button
                type="button"
                disabled={solving || extracted.length === 0}
                onClick={() => void handleSolveExtracted()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-50 text-[#D4AF37] px-5 py-2.5 text-sm font-bold"
              >
                {solving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري الحل من المذكرة...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ابدأ الحل من المذكرة وبنك الأسئلة ({extracted.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {extracted.map((q) => (
              <div
                key={q.id}
                className={`rounded-2xl border p-4 space-y-3 bg-white dark:bg-[#0D1B30] ${
                  q.needsReview
                    ? 'border-amber-400 dark:border-amber-700'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1 text-xs font-bold tabular-nums">
                      س{q.label}
                    </span>
                    <select
                      value={q.questionType}
                      onChange={(e) => {
                        const nextType = e.target.value as ExtractedPaperQuestion['questionType'];
                        updateExtracted(q.id, {
                          questionType: nextType,
                          options: nextType === 'true_false' ? ['صح', 'خطأ'] : q.options,
                        });
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                    >
                      {Object.entries(Q_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    {q.needsReview && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 px-2 py-1 text-[11px] font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{q.reviewNote || 'راجع الكلمات غير الواضحة قبل الحل'}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setExtracted((prev) => prev.filter((x) => x.id !== q.id))}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    title="حذف السؤال"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={q.prompt}
                  onChange={(e) => updateExtracted(q.id, { prompt: e.target.value, needsReview: false })}
                  placeholder="نص السؤال..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm leading-relaxed"
                />

                {q.questionType === 'mcq' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(q.options.length > 0 ? q.options : ['', '', '', '']).map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#C89B3C] w-5">
                          {['أ', 'ب', 'ج', 'د', 'هـ', 'و'][optIdx] || optIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(q.options.length > 0 ? q.options : ['', '', '', ''])];
                            nextOpts[optIdx] = e.target.value;
                            updateExtracted(q.id, { options: nextOpts });
                          }}
                          placeholder={`الاختيار ${optIdx + 1}`}
                          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: Grounded Answer Key Cards & Actions */}
      {step === 'results' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
              <p className="text-xs text-slate-500">إجمالي الأسئلة</p>
              <p className="text-2xl font-bold text-[#0A192F] dark:text-white tabular-nums">
                {summary.total}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-4">
              <p className="text-xs text-emerald-700 dark:text-emerald-300">من بنك الأسئلة</p>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {summary.fromBank}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 dark:border-sky-900/50 bg-sky-50/70 dark:bg-sky-950/20 p-4">
              <p className="text-xs text-sky-700 dark:text-sky-300">موثّق من المذكرة</p>
              <p className="text-2xl font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                {summary.fromNotes}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 p-4">
              <p className="text-xs text-amber-800 dark:text-amber-300">خارج المذكرة</p>
              <p className="text-2xl font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                {summary.outsideNotes}
              </p>
            </div>
          </div>

          {/* 3 Main Actions + Filter Tabs */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={creatingExam || solved.length === 0}
                onClick={() => void handleConvertToInteractiveExam()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-50 text-[#D4AF37] px-4 py-2.5 text-xs sm:text-sm font-bold"
              >
                {creatingExam ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                <span>حوّل الورقة إلى امتحان تفاعلي</span>
              </button>
              {canSaveToBank && (
                <button
                  type="button"
                  disabled={addingToBank || unbankedCount === 0}
                  onClick={() => void handleAddNewQuestionsToBank()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] disabled:opacity-50 text-[#0A192F] px-4 py-2.5 text-xs sm:text-sm font-bold"
                >
                  {addingToBank ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
                  <span>أضف الأسئلة الجديدة لبنك الأسئلة ({unbankedCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopyAnswerKey()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-bold"
              >
                <ClipboardCopy className="w-4 h-4 text-[#C89B3C]" />
                <span>نسخ نموذج الإجابة</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-bold"
              >
                <Printer className="w-4 h-4 text-[#C89B3C]" />
                <span>طباعة نموذج الإجابة</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              {[
                { id: 'all' as ResultFilter, label: `الكل (${summary.total})` },
                { id: 'bank' as ResultFilter, label: `من بنك الأسئلة (${summary.fromBank})` },
                { id: 'notes' as ResultFilter, label: `موثّق من المذكرة (${summary.fromNotes})` },
                { id: 'outside_notes' as ResultFilter, label: `خارج المذكرة (${summary.outsideNotes})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setResultFilter(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    resultFilter === t.id
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Solved Question Cards */}
          <div className="space-y-3">
            {filteredSolved.map((q) => {
              const badgeMeta =
                q.sourceType === 'bank'
                  ? {
                      label: 'موجود في بنك الأسئلة',
                      cls: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800',
                    }
                  : q.sourceType === 'notes'
                  ? {
                      label: 'موثّق من المذكرة',
                      cls: 'bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 border-sky-300 dark:border-sky-800',
                    }
                  : {
                      label: 'غير موجود نصاً في المذكرة',
                      cls: 'bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800',
                    };

              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1 text-xs font-bold tabular-nums">
                        س{q.label}
                      </span>
                      <span className="text-xs text-slate-500 font-semibold">
                        {Q_TYPE_LABELS[q.questionType] || 'سؤال'}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${badgeMeta.cls}`}>
                      {q.sourceType === 'outside_notes' ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{badgeMeta.label}</span>
                    </span>
                  </div>

                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                    {q.prompt}
                  </p>

                  {q.options.length > 0 && q.questionType === 'mcq' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {q.options.map((opt, oIdx) => {
                        const isAns = q.correctIndex === oIdx;
                        return (
                          <div
                            key={oIdx}
                            className={`rounded-lg border px-3 py-1.5 flex items-center gap-2 ${
                              isAns
                                ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            <span>{['أ', 'ب', 'ج', 'د', 'هـ', 'و'][oIdx] || oIdx + 1})</span>
                            <span>{opt}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 p-3 space-y-1">
                    <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      الإجابة المعتمدة:
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white whitespace-pre-line">
                      {q.answer}
                    </p>
                  </div>

                  {(q.sourceTitle || q.evidenceQuote) && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs">
                      {q.sourceTitle && (
                        <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                          المصدر: {q.sourceTitle}
                        </p>
                      )}
                      {q.evidenceQuote && (
                        <p className="text-slate-600 dark:text-slate-300 italic">
                          الدليل: «{q.evidenceQuote}»
                        </p>
                      )}
                    </div>
                  )}

                  {q.explanation && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <span className="font-bold text-slate-800 dark:text-slate-100">التوضيح: </span>
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
            {filteredSolved.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-400">
                لا توجد أسئلة ضمن هذا التصنيف.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Answer Key Modal */}
      {printPreviewOpen && (
        <div className="fixed inset-0 z-[90] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div
            dir="rtl"
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white text-slate-900 p-6 sm:p-8 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 print:hidden">
              <h3 className="text-lg font-bold text-[#0A192F]">معاينة الطباعة — نموذج الإجابة الموثّق</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 text-xs font-bold"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="border-b-2 border-[#0A192F] pb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-[#0A192F]">نموذج الإجابة الموثّق: {paperTitle}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">{scopeLabel}</p>
                </div>
                <div className="text-left text-xs text-slate-600 tabular-nums">
                  <p>الأسئلة: {summary.total}</p>
                  <p>بنك الأسئلة: {summary.fromBank} · المذكرة: {summary.fromNotes}</p>
                </div>
              </div>

              {solved.map((q) => (
                <div key={q.id} className="border-b border-slate-200 pb-3 space-y-1 text-sm">
                  <p className="font-bold text-[#0A192F]">
                    س{q.label}: {q.prompt}
                  </p>
                  <p className="font-semibold text-emerald-800 whitespace-pre-line">
                    الإجابة: {q.answer}
                  </p>
                  {q.sourceTitle && (
                    <p className="text-xs text-slate-500">
                      المصدر: {q.sourceTitle}
                      {q.evidenceQuote ? ` — «${q.evidenceQuote}»` : ''}
                    </p>
                  )}
                  {q.explanation && <p className="text-xs text-slate-600">{q.explanation}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
