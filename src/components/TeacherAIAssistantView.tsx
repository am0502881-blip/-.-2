import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  FileText,
  Flame,
  Globe,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Wand2,
  Wrench,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { safeParseJsonResponse } from '../lib/clipboard';
import type {
  DiplomaCourse,
  DiplomaDepartment,
  Exam,
  ExamAttempt,
  Group,
  LibraryItem,
  LiveQuizSessionSummary,
  PlatformSettings,
  PointReward,
  QuestionBankItem,
  QuestionItem,
  SmartRevisionPlanResult,
  Student,
  StudentAchievementState,
} from '../types';
import { ALL_GRADES } from '../types';
import type { CurriculumEntry } from '../types/curriculum';
import type { DesignCatalogTemplate } from '../types/designCatalog';
import type { PosterLaunchPrefill } from '../types/poster';
import { makeId, saveQuestionBankItem, saveRemedialAssignment } from '../services/platformService';
import {
  GooglePasteAnalyzerPanel,
  GoogleWebSearchPanel,
} from './GoogleAIAssistantBar';
import { LiveQuizArena } from './LiveQuizArena';
import { SmartContentAutoAssistant } from './SmartLibraryIngestionModal';
import { SubjectLabView } from './SubjectLabView';

export type AssistantTabId =
  | 'file_pipeline'
  | 'paste_analyze'
  | 'revision_plan'
  | 'subject_lab'
  | 'live_quiz'
  | 'google_search'
  | 'tools';

interface TeacherAIAssistantViewProps {
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  attempts: ExamAttempt[];
  students: Student[];
  groups: Group[];
  achievementsList?: StudentAchievementState[];
  pointRewards?: PointReward[];
  liveQuizSessions?: LiveQuizSessionSummary[];
  settings?: PlatformSettings;
  curriculumEntries?: CurriculumEntry[];
  designCatalog?: DesignCatalogTemplate[];
  diplomaDepartments?: DiplomaDepartment[];
  diplomaCourses?: DiplomaCourse[];
  initialTab?: AssistantTabId;
  onOpenDraftInExamFactory: (draft: {
    title: string;
    subject: string;
    grade: string;
    unit?: string;
    lesson?: string;
    questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
  }) => void;
  onCreateExamFromLibraryItems?: (items: LibraryItem[]) => void;
  onOpenPosterInStudio?: (prefill: PosterLaunchPrefill) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onOpenSmartAssistant?: (initialPrompt?: string) => void;
}

interface AssistantExecutionResult {
  reply: string;
  actionType: string;
  actionPayload: {
    title?: string;
    subject?: string;
    grade?: string;
    unit?: string;
    lesson?: string;
    questions?: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
    questionIds?: string[];
    targetStudentIds?: string[];
    weakLessons?: string[];
    weakSkills?: string[];
    purpose?: string;
  };
}

const QUICK_PROMPTS = [
  'أنشئ امتحانًا من 10 أسئلة على أحدث وحدة في المكتبة',
  'جهز مراجعة وتدريبًا علاجيًا للطلاب المتراجعين دراسيًا',
  'أنشئ امتحانًا من الأسئلة التي لم تُستخدم في بنك الأسئلة',
  'حلل نتائج أحدث امتحان للمجموعة وحدد نقاط الضعف',
  'جهز واجبًا منزليًا بناءً على أكثر الأخطاء شيوعًا بين الطلاب',
  'استخرج 8 أسئلة متنوعة من أول درس متاح في المكتبة',
];

export const TeacherAIAssistantView: React.FC<TeacherAIAssistantViewProps> = ({
  libraryItems,
  questionBank,
  exams,
  attempts,
  students,
  groups,
  achievementsList = [],
  pointRewards = [],
  liveQuizSessions = [],
  settings,
  curriculumEntries = [],
  designCatalog = [],
  diplomaDepartments = [],
  diplomaCourses = [],
  initialTab,
  onOpenDraftInExamFactory,
  onCreateExamFromLibraryItems,
  onOpenPosterInStudio,
  onRefresh,
  notify,
  onOpenSmartAssistant,
}) => {
  const approvedCurriculumEntries = useMemo(
    () =>
      curriculumEntries.filter(
        (c) => c.status === 'معتمد' || c.approvalStatus === 'approved' || c.approvedForOutputs
      ),
    [curriculumEntries]
  );
  const [assistantTab, setAssistantTab] = useState<AssistantTabId>(initialTab || 'file_pipeline');

  useEffect(() => {
    if (initialTab) {
      setAssistantTab(initialTab);
    }
  }, [initialTab]);
  const [pastedDraftFromSearch, setPastedDraftFromSearch] = useState('');
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<AssistantExecutionResult | null>(null);
  const [applying, setApplying] = useState(false);

  // Smart Revision Plan state
  const [revTargetMode, setRevTargetMode] = useState<'student' | 'group'>('student');
  const [revStudentId, setRevStudentId] = useState<string>(students.find((s) => !s.isArchived)?.id || '');
  const [revGroupId, setRevGroupId] = useState<string>(groups[0]?.id || '');
  const [revLoading, setRevLoading] = useState(false);
  const [revPlan, setRevPlan] = useState<SmartRevisionPlanResult | null>(null);

  // Voice recording for executive commands
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const contextSnapshot = useMemo(() => {
    const unusedQuestions = questionBank.filter((q) => (q.usageCount || 0) === 0);

    const weakStudents = students
      .filter((s) => !s.isArchived)
      .map((s) => {
        const sAttempts = attempts.filter((a) => a.studentId === s.id && a.status !== 'in_progress' && a.maxScore);
        const avgPct =
          sAttempts.length > 0
            ? Math.round(
                sAttempts.reduce(
                  (acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100,
                  0
                ) / sAttempts.length
              )
            : 100;
        const weakLessons = new Set<string>();
        const weakSkills = new Set<string>();
        for (const att of sAttempts) {
          for (const q of att.questionBreakdown || []) {
            if (q.isCorrect === false) {
              if (q.lesson) weakLessons.add(q.lesson);
              if (q.skill) weakSkills.add(q.skill);
            }
          }
        }
        return {
          id: s.id,
          name: s.fullName,
          grade: s.grade,
          avgPct,
          weakLessons: Array.from(weakLessons),
          weakSkills: Array.from(weakSkills),
        };
      })
      .filter((s) => s.avgPct < 75);

    const recentExams = exams.slice(0, 10).map((ex) => {
      const exAtts = attempts.filter((a) => a.examId === ex.id && a.status !== 'in_progress' && a.maxScore);
      const avgPct =
        exAtts.length > 0
          ? Math.round(
              exAtts.reduce(
                (acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100,
                0
              ) / exAtts.length
            )
          : 0;
      const missedMap = new Map<string, number>();
      for (const a of exAtts) {
        for (const q of a.questionBreakdown || []) {
          if (q.isCorrect === false && q.prompt) {
            missedMap.set(q.prompt, (missedMap.get(q.prompt) || 0) + 1);
          }
        }
      }
      const missedPrompts = Array.from(missedMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([p]) => p);

      return {
        id: ex.id,
        title: ex.title,
        subject: ex.subject,
        grade: ex.grade,
        avgPct,
        attemptCount: exAtts.length,
        missedPrompts,
      };
    });

    return {
      librarySummary: [
        ...approvedCurriculumEntries.slice(0, 15).map((c) => ({
          id: `cur_${c.id}`,
          title: `[منهج معتمد ${c.academicYear} · ${c.educationSystem}] ${c.unit} — ${c.lesson}`,
          subject: c.subject,
          grade: c.grade,
          unit: c.unit,
          lesson: c.lesson,
          snippet: `${c.summary || ''}\n${c.extractedText || ''}`.slice(0, 2800),
        })),
        ...libraryItems.map((l) => ({
          id: l.id,
          title: l.title,
          subject: l.subject,
          grade: l.grade,
          unit: l.unit,
          lesson: l.lesson,
          snippet: l.extractedText.slice(0, 3500),
        })),
      ],
      unusedQuestionIds: unusedQuestions.map((q) => q.id),
      unusedBankCount: unusedQuestions.length,
      totalBankCount: questionBank.length,
      weakStudents,
      recentExams,
      groups: groups.map((g) => ({ id: g.id, name: g.name, grade: g.grade, subject: g.subject })),
      approvedCurriculumCount: approvedCurriculumEntries.length,
      designCatalogCount: designCatalog.filter((d) => d.enabled).length,
    };
  }, [approvedCurriculumEntries, designCatalog, libraryItems, questionBank, exams, attempts, students, groups]);

  const toggleVoiceCommand = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const audioBase64 = typeof reader.result === 'string' ? reader.result : '';
          if (!audioBase64) return;
          setTranscribing(true);
          try {
            const headers = await getAuthHeader();
            const resp = await fetch('/api/ai/transcribe-audio', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({ audioBase64, mimeType: blob.type || 'audio/webm' }),
            });
            const data = await safeParseJsonResponse<{ text?: string; error?: string }>(resp);
            if (resp.ok && data.text) {
              setPrompt(data.text);
              notify('success', 'تم تحويل الأمر الصوتي إلى نص جاهز للتنفيذ.');
            } else {
              notify('error', data.error || 'تعذر تفريغ الصوت.');
            }
          } catch {
            notify('error', 'فشل الاتصال بخدمة التفريغ الصوتي.');
          } finally {
            setTranscribing(false);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      notify('error', 'يرجى السماح بصلاحية الميكروفون للتسجيل الصوتي.');
    }
  };

  const handleRunCommand = async (customPrompt?: string) => {
    const queryText = (customPrompt ?? prompt).trim();
    if (!queryText) return;
    setRunning(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/teacher-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ prompt: queryText, context: contextSnapshot }),
      });
      const data = await safeParseJsonResponse<AssistantExecutionResult & { error?: string }>(resp);
      if (!resp.ok) {
        notify('error', data.error || 'تعذر تنفيذ الطلب عبر المساعد الذكي.');
        return;
      }
      setResult(data);
    } catch {
      notify('error', 'فشل الاتصال بخدمة المساعد الذكي.');
    } finally {
      setRunning(false);
    }
  };

  const resolvedBankQuestions = useMemo(() => {
    if (!result?.actionPayload.questionIds) return [];
    const idSet = new Set(result.actionPayload.questionIds);
    return questionBank
      .filter((q) => idSet.has(q.id))
      .map((q) => ({ ...q, explanation: q.explanation || '' }));
  }, [result, questionBank]);

  const draftQuestions = result?.actionPayload.questions || resolvedBankQuestions;

  const handleOpenInFactory = () => {
    if (!result || draftQuestions.length === 0) return;
    onOpenDraftInExamFactory({
      title: result.actionPayload.title || 'امتحان من المساعد الذكي',
      subject: result.actionPayload.subject || draftQuestions[0]?.lesson || 'اللغة العربية',
      grade: result.actionPayload.grade || 'الصف الأول الإعدادي',
      unit: result.actionPayload.unit,
      lesson: result.actionPayload.lesson,
      questions: draftQuestions,
    });
  };

  const handleDispatchRemedial = async () => {
    if (!result || draftQuestions.length === 0) return;
    const targets = result.actionPayload.targetStudentIds?.length
      ? students.filter((s) => result.actionPayload.targetStudentIds!.includes(s.id))
      : students.filter((s) => !s.isArchived && s.grade === result.actionPayload.grade).slice(0, 10);

    if (targets.length === 0) {
      notify('info', 'لا يوجد طلاب محددون للإرسال. يمكنك فتح الأسئلة في مصنع الامتحانات وتحديد المجموعة.');
      return;
    }

    setApplying(true);
    try {
      for (const stu of targets) {
        await saveRemedialAssignment({
          id: makeId('rem'),
          title: result.actionPayload.title || 'تدريب علاجي من المساعد الذكي',
          studentId: stu.id,
          studentName: stu.fullName,
          grade: stu.grade,
          subject: result.actionPayload.subject || stu.subjects[0] || 'اللغة العربية',
          weakLessons: result.actionPayload.weakLessons || [],
          weakSkills: result.actionPayload.weakSkills || [],
          questions: draftQuestions,
          preScorePct: 50,
          status: 'assigned',
          createdAt: new Date().toISOString(),
        });
      }
      notify('success', `تم إرسال الواجب العلاجي بنجاح إلى ${targets.length} طالب.`);
      await onRefresh();
    } finally {
      setApplying(false);
    }
  };

  const handleSaveToBank = async () => {
    if (draftQuestions.length === 0) return;
    setApplying(true);
    try {
      for (const q of draftQuestions) {
        await saveQuestionBankItem({
          id: makeId('qb'),
          prompt: q.prompt,
          type: q.type,
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          grade: result?.actionPayload.grade || 'الصف الأول الإعدادي',
          subject: result?.actionPayload.subject || 'اللغة العربية',
          unit: result?.actionPayload.unit || q.unit || '',
          lesson: result?.actionPayload.lesson || q.lesson || '',
          skill: q.skill || 'الفهم والاستيعاب',
          points: q.points || 1,
          difficulty: q.difficulty || 'medium',
          sourceTitle: 'مساعد المعلم الذكي',
          createdAt: new Date().toISOString(),
        });
      }
      notify('success', `تم حفظ ${draftQuestions.length} سؤالاً في بنك الأسئلة.`);
      await onRefresh();
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-display font-bold">مركز مساعد جوجل الذكي للمعلم</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تحليل النصوص وتصنيفها تلقائياً · بحث جوجل التعليمي بالمصادر · تنفيذ الأوامر المباشر على بيانات المنصة
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
            <span>
              المصادر: {libraryItems.length} · المناهج المعتمدة: {approvedCurriculumEntries.length} · غير المستخدمة بالبنك: {contextSnapshot.unusedBankCount}
            </span>
            {onOpenSmartAssistant && (
              <button
                type="button"
                onClick={() => onOpenSmartAssistant()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>فتح المساعد الذكي الشامل (Gemini + محلي)</span>
              </button>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setAssistantTab('file_pipeline')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'file_pipeline'
                ? 'bg-[#0A192F] text-[#D4AF37] shadow-sm'
                : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>المساعد التلقائي للملفات والنصوص (تلخيص + انفوجرافيك)</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistantTab('paste_analyze')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'paste_analyze'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>لصق نص وتصنيف وبناء أسئلة</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistantTab('revision_plan')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'revision_plan'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>خطة المراجعة الذكية</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistantTab('subject_lab')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'subject_lab'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>مختبر العربي والخرائط الصماء</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistantTab('live_quiz')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'live_quiz'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>تحدي الحصة المباشر</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistantTab('google_search')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'google_search'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>بحث جوجل التعليمي المباشر</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistantTab('tools')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              assistantTab === 'tools'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>التنفيذ الذكي على المنصة</span>
          </button>
        </div>

        {assistantTab === 'file_pipeline' && (
          <SmartContentAutoAssistant
            variant="inline"
            initialMode="paste_only"
            groups={groups}
            subjects={settings?.subjects}
            folders={settings?.customLibraryFolders}
            settings={settings}
            diplomaDepartments={diplomaDepartments}
            diplomaCourses={diplomaCourses}
            onSaved={onRefresh}
            onSavedAndCreateExam={(savedItems) => {
              if (onCreateExamFromLibraryItems) {
                onCreateExamFromLibraryItems(savedItems);
              }
            }}
            onOpenPosterInStudio={onOpenPosterInStudio}
            notify={notify}
          />
        )}

        {assistantTab === 'paste_analyze' && (
          <GooglePasteAnalyzerPanel
            initialText={pastedDraftFromSearch}
            onOpenDraftInExamFactory={onOpenDraftInExamFactory}
            onRefresh={onRefresh}
            notify={notify}
          />
        )}

        {assistantTab === 'revision_plan' && (() => {
          const activeStudents = students.filter((s) => !s.isArchived);
          const effectiveSid = revStudentId || activeStudents[0]?.id || '';
          const effectiveGid = revGroupId || groups[0]?.id || '';
          const targetStudents =
            revTargetMode === 'student'
              ? activeStudents.filter((s) => s.id === effectiveSid)
              : activeStudents.filter((s) => s.groupIds.includes(effectiveGid));
          const targetIds = new Set(targetStudents.map((s) => s.id));
          const wrongQuestions = attempts
            .filter((a) => targetIds.has(a.studentId) && a.status !== 'in_progress')
            .flatMap((a) =>
              (a.questionBreakdown || [])
                .filter((q) => q.isCorrect === false && q.prompt)
                .map((q) => ({
                  examTitle: a.examTitle || 'امتحان',
                  prompt: q.prompt || '',
                  studentAnswer: q.studentAnswer || '',
                  correctAnswer: q.correctAnswer || '',
                  lesson: q.lesson || '',
                  skill: q.skill || '',
                  type: q.type || 'اختر الإجابة الصحيحة',
                }))
            );

          const selectedStudentObj = targetStudents[0];
          const selectedGroupObj = groups.find((g) => g.id === effectiveGid);
          const targetLabel =
            revTargetMode === 'student'
              ? selectedStudentObj?.fullName || 'طالب'
              : selectedGroupObj?.name || 'مجموعة';
          const targetSubject =
            revTargetMode === 'student'
              ? selectedStudentObj?.subjects[0] || 'اللغة العربية'
              : selectedGroupObj?.subject || 'اللغة العربية';
          const targetGrade =
            revTargetMode === 'student'
              ? selectedStudentObj?.grade || 'الصف الأول الإعدادي'
              : selectedGroupObj?.grade || 'الصف الأول الإعدادي';

          const runSmartRevision = async () => {
            if (wrongQuestions.length === 0) {
              notify('info', 'لا توجد أخطاء مسجلة لهذا الطالب أو المجموعة عبر الامتحانات حتى الآن.');
              return;
            }
            setRevLoading(true);
            try {
              const headers = await getAuthHeader();
              const resp = await fetch('/api/ai/smart-revision-plan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({
                  studentName: targetLabel,
                  subject: targetSubject,
                  grade: targetGrade,
                  wrongQuestions,
                  questionCount: Math.min(15, Math.max(6, wrongQuestions.length + 2)),
                }),
              });
              const data = await safeParseJsonResponse<SmartRevisionPlanResult & { error?: string }>(resp);
              if (!resp.ok) throw new Error(data.error || 'تعذر توليد خطة المراجعة.');
              setRevPlan(data as SmartRevisionPlanResult);
              notify('success', 'تم تحليل كافة الأخطاء عبر الامتحانات وبناء خطة المراجعة والاختبار التجميعي!');
            } catch (err) {
              notify('error', err instanceof Error ? err.message : 'فشل إنشاء خطة المراجعة.');
            } finally {
              setRevLoading(false);
            }
          };

          const dispatchRevisionRemedial = async () => {
            if (!revPlan || targetStudents.length === 0) return;
            setApplying(true);
            try {
              for (const stu of targetStudents) {
                await saveRemedialAssignment({
                  id: makeId('rem'),
                  title: revPlan.examTitle,
                  studentId: stu.id,
                  studentName: stu.fullName,
                  grade: stu.grade,
                  subject: targetSubject,
                  weakLessons: Array.from(new Set(wrongQuestions.map((w) => w.lesson).filter(Boolean))),
                  weakSkills: Array.from(new Set(wrongQuestions.map((w) => w.skill).filter(Boolean))),
                  questions: revPlan.questions,
                  preScorePct: 50,
                  status: 'assigned',
                  createdAt: new Date().toISOString(),
                });
              }
              notify('success', `تم إرسال الاختبار التجميعي المخصص لبوابة (${targetStudents.length}) طالب!`);
              await onRefresh();
            } finally {
              setApplying(false);
            }
          };

          const saveRevToBank = async () => {
            if (!revPlan?.questions.length) return;
            setApplying(true);
            try {
              for (const q of revPlan.questions) {
                await saveQuestionBankItem({
                  id: makeId('qb'),
                  prompt: q.prompt,
                  type: q.type,
                  options: q.options || [],
                  correctAnswer: q.correctAnswer,
                  explanation: q.explanation,
                  grade: targetGrade,
                  subject: targetSubject,
                  lesson: q.lesson || 'مراجعة تجميعية',
                  skill: q.skill || 'معالجة نقاط الضعف',
                  points: q.points || 1,
                  difficulty: q.difficulty || 'medium',
                  sourceTitle: 'خطة المراجعة الذكية',
                  createdAt: new Date().toISOString(),
                });
              }
              notify('success', `تم حفظ ${revPlan.questions.length} سؤال في بنك الأسئلة.`);
              await onRefresh();
            } finally {
              setApplying(false);
            }
          };

          return (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-black text-[#0A192F] dark:text-white">
                      خطة المراجعة الذكية عبر الامتحانات المتعددة
                    </h3>
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      تجميع تلقائي لكل الأسئلة التي أخطأ فيها الطالب أو المجموعة عبر كافة الامتحانات السابقة وتوليد خطة علاجية + اختبار تجميعي مخصص
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1">
                    <button
                      type="button"
                      onClick={() => setRevTargetMode('student')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        revTargetMode === 'student' ? 'bg-[#0A192F] text-[#D4AF37]' : 'text-slate-500'
                      }`}
                    >
                      حسب طالب محدد
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevTargetMode('group')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        revTargetMode === 'group' ? 'bg-[#0A192F] text-[#D4AF37]' : 'text-slate-500'
                      }`}
                    >
                      حسب مجموعة كاملة
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                  {revTargetMode === 'student' ? (
                    <select
                      value={effectiveSid}
                      onChange={(e) => {
                        setRevStudentId(e.target.value);
                        setRevPlan(null);
                      }}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      {activeStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} — {s.grade}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={effectiveGid}
                      onChange={(e) => {
                        setRevGroupId(e.target.value);
                        setRevPlan(null);
                      }}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} — {g.grade}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-rose-600 tabular-nums shrink-0">
                    الأخطاء المتجمعة: {wrongQuestions.length} خطأ
                  </div>

                  <button
                    type="button"
                    onClick={runSmartRevision}
                    disabled={revLoading || wrongQuestions.length === 0}
                    className="px-5 py-2.5 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-xs hover:bg-[#13294B] disabled:opacity-50 flex items-center justify-center gap-2 shrink-0"
                  >
                    <Brain className="w-4 h-4" />
                    {revLoading ? 'جارٍ تحليل الأخطاء وتوليد الاختبار...' : 'تحليل الأخطاء وبناء خطة المراجعة'}
                  </button>
                </div>

                {wrongQuestions.length > 0 && (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pt-1">
                    {wrongQuestions.slice(0, 12).map((w, idx) => (
                      <div
                        key={idx}
                        className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 flex flex-wrap justify-between gap-2"
                      >
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-xl">
                          • {w.prompt}
                        </span>
                        <span className="text-slate-500">
                          {w.examTitle} {w.lesson ? `(${w.lesson})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {revPlan && (
                <div className="rounded-2xl border border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div>
                      <h4 className="text-base font-black text-[#0A192F] dark:text-white">{revPlan.examTitle}</h4>
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">{revPlan.diagnosis}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDraftInExamFactory({
                            title: revPlan.examTitle,
                            subject: targetSubject,
                            grade: targetGrade,
                            questions: revPlan.questions,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black"
                      >
                        فتح في مصنع الامتحانات
                      </button>
                      <button
                        type="button"
                        disabled={applying}
                        onClick={dispatchRevisionRemedial}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-50"
                      >
                        إرسال كاختبار علاجي لبوابة الطالب
                      </button>
                      <button
                        type="button"
                        disabled={applying}
                        onClick={saveRevToBank}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black"
                      >
                        حفظ بالبنك
                      </button>
                    </div>
                  </div>

                  {/* Revision Roadmap */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {revPlan.revisionSteps.map((st) => (
                      <div
                        key={st.stepNumber}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-1.5"
                      >
                        <div className="text-xs font-black text-[#C89B3C]">
                          الخطوة {st.stepNumber}: {st.focusTopic}
                        </div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{st.explanation}</p>
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          تدريب تطبيقي: {st.practiceTip}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200">
                    توصية الإتقان: {revPlan.masteryAdvice}
                  </div>

                  {/* Cumulative Questions Preview */}
                  <div className="space-y-2">
                    <h5 className="text-xs font-black text-[#0A192F] dark:text-white">
                      أسئلة الاختبار التجميعي المقترح ({revPlan.questions.length} أسئلة)
                    </h5>
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {revPlan.questions.map((q, idx) => (
                        <div
                          key={q.id || idx}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                        >
                          <div className="font-black text-slate-900 dark:text-white">
                            {idx + 1}. [{q.type}] {q.prompt}
                          </div>
                          <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                            الإجابة: {q.correctAnswer} — {q.explanation}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {assistantTab === 'subject_lab' && (
          <SubjectLabView
            grades={ALL_GRADES as unknown as string[]}
            onNotify={(msg, type) => notify(type || 'info', msg)}
            onExportQuestionsToBuilder={(payload) =>
              onOpenDraftInExamFactory({
                title: payload.title,
                subject: payload.subject,
                grade: payload.grade,
                questions: payload.questions.map((q) => {
                  const ans = payload.answerKey.find((a) => a.id === q.id);
                  return {
                    ...q,
                    correctAnswer: ans?.correctAnswer || '',
                    explanation: ans?.explanation || '',
                  };
                }),
              })
            }
            onRefresh={onRefresh}
          />
        )}

        {assistantTab === 'live_quiz' && (
          <LiveQuizArena
            mode="teacher"
            questionBank={questionBank}
            exams={exams}
            students={students}
            groups={groups}
            achievementsList={achievementsList}
            pointRewards={pointRewards}
            liveQuizSessions={liveQuizSessions}
            onNotify={(msg, type) => notify(type || 'info', msg)}
            onRefresh={onRefresh}
          />
        )}

        {assistantTab === 'google_search' && (
          <GoogleWebSearchPanel
            onUseAsPastedText={(text) => {
              setPastedDraftFromSearch(text);
              setAssistantTab('paste_analyze');
            }}
            onRefresh={onRefresh}
            notify={notify}
          />
        )}

        {assistantTab === 'tools' && (
          <div className="space-y-5">
            {/* Quick Executable Action Chips */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setPrompt(qp);
                    void handleRunCommand(qp);
                  }}
                  className="text-right rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-between gap-2"
                >
                  <span className="truncate">{qp}</span>
                  <ArrowLeft className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                </button>
              ))}
            </div>

            {/* Command Input + Voice */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRunCommand();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="اكتب أمرك للأستاذ المساعد: مثلاً أنشئ امتحاناً على الوحدة الثانية للصف الأول الإعدادي..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm"
              />
              <button
                type="button"
                onClick={toggleVoiceCommand}
                disabled={transcribing}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold border ${
                  recording
                    ? 'bg-red-600 text-white border-red-600'
                    : 'border-slate-300 dark:border-slate-700 hover:border-[#C89B3C]'
                }`}
                title="تحدث بالأمر صوتياً"
              >
                {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#C89B3C]" />}
                <span>{transcribing ? 'تفريغ...' : recording ? 'إيقاف' : 'صوت'}</span>
              </button>
              <button
                type="submit"
                disabled={running || !prompt.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-6 py-3 text-sm font-bold disabled:opacity-60 whitespace-nowrap"
              >
                <Send className="w-4 h-4 text-[#D4AF37]" />
                <span>{running ? 'جاري التنفيذ...' : 'تنفيذ الأمر'}</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Execution Result Panel for Tools Mode */}
      {assistantTab === 'tools' && result && (
        <div className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>تم تنفيذ الطلب</span>
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                {result.reply}
              </p>
            </div>
          </div>

          {draftQuestions.length > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenInFactory}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  <span>فتح المسودة في مصنع الامتحانات ({draftQuestions.length} سؤال)</span>
                </button>
                {result.actionType === 'remedial_draft' && (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={handleDispatchRemedial}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-bold"
                  >
                    <span>إرسال مباشرة كواجب علاجي للطلاب المستهدفين</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={applying}
                  onClick={handleSaveToBank}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
                >
                  <span>حفظ الأسئلة في بنك الأسئلة</span>
                </button>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto pt-2">
                {draftQuestions.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">
                      س{idx + 1} [{q.type} · {q.skill || 'عام'}]: {q.prompt}
                    </p>
                    <p className="text-emerald-700 dark:text-emerald-400">
                      الإجابة النموذجية: {q.correctAnswer}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
