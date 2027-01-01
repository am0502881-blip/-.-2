import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Layers,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
  DiplomaSource,
} from '../../types';
import {
  extractDiplomaSourceTextFromDataUrl,
  extractDiplomaSourceTextFromFile,
  generateDiplomaMcqExam,
  makeId,
  saveDiplomaBankQuestion,
  saveDiplomaExam,
  saveDiplomaSource,
} from '../../services/platformService';
import {
  doesDiplomaCourseMatchDepartment,
  doesDiplomaSourceMatchCourse,
  isSourceExamEligible,
  type DiplomaSharedContext,
} from './diplomaTypes';

type BatchMixMode =
  | 'mixed_balanced'
  | 'alternating'
  | 'mcq_heavy'
  | 'tf_heavy'
  | 'true_false'
  | 'mcq4';

interface UploadedDocChunk {
  id: string;
  name: string;
  text: string;
}

interface GeneratedBatchExamSummary {
  id: string;
  title: string;
  totalQuestions: number;
  tfCount: number;
  mcqCount: number;
  isPrivate: boolean;
}

export interface DiplomaBatchExamFactoryModalProps {
  open: boolean;
  onClose: () => void;
  ctx: DiplomaSharedContext;
  accessibleCourses: DiplomaCourse[];
  canManageExams: boolean;
  canApproveContent: boolean;
  defaultCourseId?: string;
}

const MIX_MODES: Array<{ id: BatchMixMode; label: string; desc: string }> = [
  { id: 'mixed_balanced', label: 'متوازن: صح وخطأ + اختر', desc: '50% صح وخطأ + 50% اختر من متعدد' },
  { id: 'alternating', label: 'امتحانات بالتبادل', desc: 'نموذج صح وخطأ ثم نموذج اختر بالتتابع' },
  { id: 'tf_heavy', label: 'أغلبها صح وخطأ', desc: '70% صح وخطأ + 30% اختر' },
  { id: 'mcq_heavy', label: 'أغلبها اختر', desc: '70% اختر + 30% صح وخطأ' },
  { id: 'true_false', label: 'صح وخطأ فقط', desc: '100% أسئلة صح وخطأ' },
  { id: 'mcq4', label: 'اختر من متعدد فقط', desc: '100% اختيار من 4 بدائل' },
];

const CHUNK_CHAR_SIZE = 14000;
const COOLDOWN_MS = 2000;

function splitTextIntoBalancedChunks(fullText: string, targetExams: number): string[] {
  const cleaned = fullText.replace(/\r\n?/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= CHUNK_CHAR_SIZE) return [cleaned];

  // Try to split on paragraphs so sentences/concepts never break mid-line
  const rawParagraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let buf = '';
  const dynamicSize = Math.min(
    40000,
    Math.max(8000, Math.ceil(cleaned.length / Math.max(1, targetExams)))
  );

  for (const para of rawParagraphs) {
    if (buf.length > 0 && buf.length + para.length + 2 > dynamicSize) {
      chunks.push(buf);
      buf = para;
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
    }
  }
  if (buf.trim()) chunks.push(buf);

  // Fallback fixed slices if the PDF text had no blank lines
  if (chunks.length === 1 && cleaned.length > dynamicSize * 1.5) {
    const fixed: string[] = [];
    for (let i = 0; i < cleaned.length; i += dynamicSize) {
      fixed.push(cleaned.slice(i, i + dynamicSize));
    }
    return fixed;
  }
  return chunks;
}

function serializeSourceForBatch(s: DiplomaSource): string {
  const parts = [`=== مرجع: ${s.title} ===`];
  if (s.summary?.trim()) parts.push(`الملخص:\n${s.summary.trim()}`);
  if (Array.isArray(s.focusPoints) && s.focusPoints.length > 0) {
    parts.push(
      `نقاط التركيز:\n${s.focusPoints.map((fp) => `- ${fp.title}: ${fp.detail}`).join('\n')}`
    );
  }
  if (s.extractedText?.trim()) parts.push(s.extractedText.trim());
  return parts.join('\n\n');
}

function computeExamSplit(
  mode: BatchMixMode,
  examIndex: number,
  qCount: number
): { style: 'mcq4' | 'true_false' | 'mixed'; tfCount: number; mcqCount: number; label: string } {
  if (mode === 'true_false') {
    return { style: 'true_false', tfCount: qCount, mcqCount: 0, label: 'صح وخطأ' };
  }
  if (mode === 'mcq4') {
    return { style: 'mcq4', tfCount: 0, mcqCount: qCount, label: 'اختر من متعدد' };
  }
  if (mode === 'alternating') {
    const isTf = examIndex % 2 === 0;
    return isTf
      ? { style: 'true_false', tfCount: qCount, mcqCount: 0, label: 'صح وخطأ' }
      : { style: 'mcq4', tfCount: 0, mcqCount: qCount, label: 'اختر من متعدد' };
  }
  if (mode === 'tf_heavy') {
    const tfCount = Math.max(1, Math.round(qCount * 0.7));
    return {
      style: 'mixed',
      tfCount,
      mcqCount: Math.max(0, qCount - tfCount),
      label: 'صح وخطأ + اختر',
    };
  }
  if (mode === 'mcq_heavy') {
    const mcqCount = Math.max(1, Math.round(qCount * 0.7));
    return {
      style: 'mixed',
      tfCount: Math.max(0, qCount - mcqCount),
      mcqCount,
      label: 'اختر + صح وخطأ',
    };
  }
  const tfCount = Math.floor(qCount / 2);
  return {
    style: 'mixed',
    tfCount,
    mcqCount: qCount - tfCount,
    label: 'صح وخطأ + اختر',
  };
}

function isTrueFalseQuestion(q: DiplomaMcqQuestion): boolean {
  if (!Array.isArray(q.options) || q.options.length !== 2) return false;
  const a = (q.options[0] || '').trim();
  const b = (q.options[1] || '').trim();
  return a === 'صح' && (b === 'خطأ' || b.includes('خط'));
}

export const DiplomaBatchExamFactoryModal: React.FC<DiplomaBatchExamFactoryModalProps> = ({
  open,
  onClose,
  ctx,
  accessibleCourses,
  canManageExams,
  canApproveContent,
  defaultCourseId,
}) => {
  const [departmentId, setDepartmentId] = useState('');
  const [courseId, setCourseId] = useState(defaultCourseId || accessibleCourses[0]?.id || '');
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocChunk[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [extractingFiles, setExtractingFiles] = useState(false);

  const [baseTitle, setBaseTitle] = useState('');
  const [examCount, setExamCount] = useState(5);
  const [questionsPerExam, setQuestionsPerExam] = useState(20);
  const [mixMode, setMixMode] = useState<BatchMixMode>('mixed_balanced');
  const [publishOfficially, setPublishOfficially] = useState(canManageExams);
  const [durationMinutes, setDurationMinutes] = useState(25);

  const [running, setRunning] = useState(false);
  const [progressCurrent, setProgressCurrent] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [progressStatus, setProgressStatus] = useState('');
  const [results, setResults] = useState<GeneratedBatchExamSummary[]>([]);
  const [batchError, setBatchError] = useState('');

  const stopRequestedRef = useRef(false);

  const filteredCourses = useMemo(() => {
    if (!departmentId) return accessibleCourses;
    return accessibleCourses.filter((c) =>
      doesDiplomaCourseMatchDepartment(c, departmentId, ctx.departments)
    );
  }, [accessibleCourses, departmentId, ctx.departments]);

  const activeCourse = useMemo(() => {
    if (filteredCourses.length === 0) return undefined;
    return filteredCourses.find((c) => c.id === courseId) || filteredCourses[0];
  }, [filteredCourses, courseId]);

  const eligibleSources = useMemo(() => {
    if (!activeCourse) return [] as DiplomaSource[];
    return ctx.sources.filter((s) => {
      const ok =
        isSourceExamEligible(s) ||
        (s.createdByUid === ctx.currentUserUid && (s.approvalStatus || 'approved') !== 'rejected');
      if (!ok) return false;
      if (departmentId && s.departmentId && s.departmentId !== departmentId) return false;
      return doesDiplomaSourceMatchCourse(s, activeCourse);
    });
  }, [ctx.sources, ctx.currentUserUid, activeCourse, departmentId]);

  if (!open) return null;

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setExtractingFiles(true);
    setBatchError('');
    try {
      const extractedList: UploadedDocChunk[] = [];
      let emptyCount = 0;
      for (const file of files) {
        try {
          const res = await extractDiplomaSourceTextFromFile(file);
          if (res.extractedText && res.extractedText.trim().length >= 15) {
            extractedList.push({
              id: makeId('udoc'),
              name: file.name,
              text: res.extractedText.trim(),
            });
          } else {
            emptyCount += 1;
          }
        } catch {
          emptyCount += 1;
        }
      }
      if (extractedList.length > 0) {
        setUploadedDocs((prev) => [...prev, ...extractedList]);
        const totalChars = extractedList.reduce((sum, d) => sum + d.text.length, 0);
        ctx.notify(
          'success',
          `تمت قراءة ${extractedList.length} ملف بنجاح (${totalChars.toLocaleString('ar-EG')} حرف).${
            emptyCount > 0 ? ` تعذرت قراءة ${emptyCount} ملف.` : ''
          }`
        );
      } else {
        ctx.notify('error', 'لم يتم استخراج نص واضح من الملفات المحددة. تأكد أن الملف يحتوي على نص قابل للقراءة.');
      }
    } finally {
      setExtractingFiles(false);
      e.target.value = '';
    }
  };

  const handleStartBatch = async () => {
    setBatchError('');
    setResults([]);
    stopRequestedRef.current = false;

    const chosenSources = eligibleSources.filter((s) => selectedSourceIds.includes(s.id));
    if (chosenSources.length === 0 && uploadedDocs.length === 0 && pastedText.trim().length < 30) {
      setBatchError(
        departmentId && filteredCourses.length === 0
          ? 'لا يوجد منهج أو خطة دراسية خاصة بهذا القسم حالياً — اختر قسماً آخر أو ارفع ملفاً مباشرة.'
          : 'ارفع ملف PDF واحد أو أكثر، أو اختر من مكتبة المقرر المحدد، أو الصق النص أولاً.'
      );
      return;
    }

    setRunning(true);
    setProgressTotal(examCount);
    setProgressCurrent(0);
    setProgressStatus('جاري تجهيز وتقسيم محتوى الملفات بالكامل...');

    try {
      const updatedSourcesMap = new Map<string, DiplomaSource>();
      const textParts: string[] = [];

      for (const s of chosenSources) {
        let working = s;
        if (
          working.fileDataUrl &&
          (!working.extractedText?.trim() || /^--\s*\d+\s+of\s+\d+\s*--/m.test(working.extractedText))
        ) {
          try {
            const extracted = await extractDiplomaSourceTextFromDataUrl(
              working.fileDataUrl,
              working.fileName || working.title,
              working.fileMime
            );
            if (extracted) {
              working = { ...working, extractedText: extracted, updatedAt: new Date().toISOString() };
              await saveDiplomaSource(working);
              updatedSourcesMap.set(working.id, working);
            }
          } catch {
            // keep existing summary/focus points
          }
        }
        textParts.push(serializeSourceForBatch(working));
      }

      if (updatedSourcesMap.size > 0) {
        ctx.onPatchLocalState({
          diplomaSources: ctx.sources.map((x) => updatedSourcesMap.get(x.id) || x),
        });
      }

      for (const doc of uploadedDocs) {
        textParts.push(`=== ملف مرفوع: ${doc.name} ===\n${doc.text}`);
      }
      if (pastedText.trim().length >= 30) {
        textParts.push(pastedText.trim());
      }

      const combinedText = textParts.join('\n\n').trim();
      if (combinedText.length < 30) {
        setBatchError('المحتوى النصي قصير جداً لتوليد حزمة امتحانات.');
        return;
      }

      const chunks = splitTextIntoBalancedChunks(combinedText, examCount);
      const courseName = activeCourse?.name || chosenSources[0]?.courseName || 'الدبلومة التربوية';
      const defaultTitleRoot =
        baseTitle.trim() ||
        uploadedDocs[0]?.name.replace(/\.[^.]+$/, '') ||
        chosenSources[0]?.title ||
        courseName;
      const isPrivateExam = !(canManageExams && publishOfficially);

      const avoidPrompts: string[] = [];
      const createdExams: DiplomaExam[] = [];
      const createdBankQs: DiplomaBankQuestion[] = [];
      const summaries: GeneratedBatchExamSummary[] = [];

      for (let i = 0; i < examCount; i += 1) {
        if (stopRequestedRef.current) break;

        const split = computeExamSplit(mixMode, i, questionsPerExam);
        const chunk = chunks[i % chunks.length];
        const partTag =
          chunks.length > 1 ? ` — جزء ${(i % chunks.length) + 1}/${chunks.length}` : '';
        const examTitle = `${defaultTitleRoot} — نموذج ${i + 1} (${split.label})${partTag}`;

        setProgressCurrent(i + 1);
        setProgressStatus(`جاري توليد الامتحان ${i + 1} من ${examCount}: ${split.label}...`);

        const resp = await generateDiplomaMcqExam({
          title: examTitle,
          departmentName: ctx.memberProfile?.departmentName,
          courseName,
          bookName: (
            uploadedDocs.map((d) => d.name).join(' + ') ||
            chosenSources.map((s) => s.title).join(' + ') ||
            courseName
          ).slice(0, 180),
          lessonName: `نموذج ${i + 1}${partTag}`,
          sourceText: chunk,
          questionCount: questionsPerExam,
          mode: 'standard',
          questionStyle: split.style,
          exactTrueFalseCount: split.style === 'mixed' ? split.tfCount : undefined,
          exactMcqCount: split.style === 'mixed' ? split.mcqCount : undefined,
          avoidPrompts: avoidPrompts.slice(-70),
          dueMistakes: [],
        });

        const generated = resp.questions || [];
        if (generated.length === 0) continue;

        for (const gq of generated) {
          avoidPrompts.push(gq.prompt);
        }

        const now = new Date().toISOString();
        const bankQsForExam: DiplomaBankQuestion[] = generated.map((q) => {
          const isTf = isTrueFalseQuestion(q);
          return {
            id: makeId('dbkq'),
            trackId: activeCourse?.trackIds?.[0] || chosenSources[0]?.trackId,
            departmentId: ctx.memberProfile?.departmentId || chosenSources[0]?.departmentId,
            courseId: activeCourse?.id || chosenSources[0]?.courseId,
            courseName,
            questionType: isTf ? 'true_false' : 'mcq',
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            focusTip: q.focusTip,
            difficulty: 'medium',
            marks: q.marks || 1,
            approvalStatus: canApproveContent || canManageExams || ctx.isOwner ? 'approved' : 'pending_review',
            createdByUid: ctx.currentUserUid,
            createdByName: ctx.currentUserName,
            createdAt: now,
            updatedAt: now,
          };
        });

        // Save questions in small parallel batches
        for (let b = 0; b < bankQsForExam.length; b += 5) {
          const slice = bankQsForExam.slice(b, b + 5);
          const saved = await Promise.all(slice.map((qObj) => saveDiplomaBankQuestion(qObj)));
          createdBankQs.push(...saved);
        }

        const tfCount = generated.filter((q) => isTrueFalseQuestion(q)).length;
        const mcqCount = Math.max(0, generated.length - tfCount);
        const qTypes = Array.from(
          new Set(
            [
              ...(mcqCount > 0 ? (['mcq'] as const) : []),
              ...(tfCount > 0 ? (['true_false'] as const) : []),
            ]
          )
        );

        const examObj: DiplomaExam = {
          id: makeId('dexm'),
          title: examTitle,
          courseId: activeCourse?.id || chosenSources[0]?.courseId,
          courseName,
          departmentId: ctx.memberProfile?.departmentId || chosenSources[0]?.departmentId,
          departmentName: ctx.memberProfile?.departmentName || chosenSources[0]?.departmentName,
          trackId: activeCourse?.trackIds?.[0] || chosenSources[0]?.trackId,
          durationMinutes,
          questions: generated,
          questionTypes: qTypes,
          sourceIds: chosenSources.map((s) => s.id).slice(0, 30),
          shuffleQuestions: true,
          shuffleOptions: true,
          includesMistakesCount: 0,
          mode: 'standard',
          examOrigin: isPrivateExam ? 'student_self' : 'official',
          examKind: isPrivateExam ? 'practice' : 'official',
          totalMarks: generated.reduce((s, q) => s + (q.marks || 1), 0),
          passingScorePct: 60,
          answerRevealPolicy: 'immediate',
          isPrivate: isPrivateExam,
          publishedToDept: !isPrivateExam,
          maxAttempts: isPrivateExam ? 99 : 3,
          createdByRole: ctx.isOwner ? 'owner' : canManageExams ? 'dept_admin' : 'member',
          createdByUid: ctx.currentUserUid,
          createdByName: ctx.currentUserName,
          createdAt: now,
          updatedAt: now,
        };

        await saveDiplomaExam(examObj);
        createdExams.push(examObj);
        const summaryItem: GeneratedBatchExamSummary = {
          id: examObj.id,
          title: examObj.title,
          totalQuestions: generated.length,
          tfCount,
          mcqCount,
          isPrivate: isPrivateExam,
        };
        summaries.push(summaryItem);
        setResults([...summaries]);

        // Patch state progressively so exams appear immediately even if user stops early
        ctx.onPatchLocalState({
          diplomaExams: [...createdExams, ...ctx.exams],
          diplomaQuestionBank: [...createdBankQs, ...ctx.questionBank],
        });

        if (i < examCount - 1 && !stopRequestedRef.current) {
          setProgressStatus(`تم حفظ نموذج ${i + 1} (${tfCount} صح/خطأ · ${mcqCount} اختر). استراحة قصيرة...`);
          await new Promise((r) => window.setTimeout(r, COOLDOWN_MS));
        }
      }

      if (createdExams.length > 0) {
        const totalQs = createdExams.reduce((sum, e) => sum + e.questions.length, 0);
        ctx.notify(
          'success',
          `تم إنشاء ${createdExams.length} امتحان بإجمالي ${totalQs} سؤال (صح وخطأ + اختر) وحفظها في البنك والامتحانات.`
        );
        setProgressStatus(
          stopRequestedRef.current
            ? `تم إيقاف التوليد وحفظ ${createdExams.length} امتحان بنجاح.`
            : `اكتمل توليد ${createdExams.length} امتحان بنجاح!`
        );
      } else {
        setBatchError('لم يتم توليد أسئلة صالحة. جرّب تقليل عدد الأسئلة لكل امتحان أو التأكد من وضوح النص.');
      }
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'حدث خطأ أثناء توليد حزمة الامتحانات.');
    } finally {
      setRunning(false);
    }
  };

  const totalPlannedQuestions = examCount * questionsPerExam;
  const pct = progressTotal > 0 ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100)) : 0;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 no-print"
      onClick={() => !running && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="مصنع الامتحانات المكثفة - صح وخطأ واختر"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </span>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                مصنع الامتحانات المكثّفة (صح وخطأ + اختر)
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ارفع ملفّات الـ PDF الخاصة بالدبلومة التربوية أو اخترها من المكتبة، وسيتم تقسيمها بالكامل وتوليد عدة امتحانات متنوعة بدون تكرار وبضغطة واحدة.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-[#C89B3C] disabled:opacity-40"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Department + Course + Base Title */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-200">
              1. التخصص / القسم
            </label>
            <select
              disabled={running}
              value={departmentId}
              onChange={(e) => {
                const nextDept = e.target.value;
                setDepartmentId(nextDept);
                const allowed = nextDept
                  ? accessibleCourses.filter((c) =>
                      doesDiplomaCourseMatchDepartment(c, nextDept, ctx.departments)
                    )
                  : accessibleCourses;
                setCourseId(allowed[0]?.id || '');
                setSelectedSourceIds([]);
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">كل التخصصات المسموحة</option>
              {ctx.departments
                .filter((d) => !d.isShared && !d.archived)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-200">
              2. المقرر التربوي
            </label>
            <select
              disabled={running || (Boolean(departmentId) && filteredCourses.length === 0)}
              value={activeCourse?.id || ''}
              onChange={(e) => {
                setCourseId(e.target.value);
                setSelectedSourceIds([]);
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs disabled:opacity-60"
            >
              {filteredCourses.length === 0 ? (
                <option value="">لا يوجد منهج أو خطة دراسية لهذا القسم</option>
              ) : (
                filteredCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-200">
              عنوان الحزمة (اختياري)
            </label>
            <input
              type="text"
              disabled={running}
              value={baseTitle}
              onChange={(e) => setBaseTitle(e.target.value)}
              placeholder="مثال: تطبيقات تربوية — مراجعة شاملة"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {departmentId && filteredCourses.length === 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            لا يوجد منهج أو خطة دراسية خاصة بهذا القسم حالياً — اختر قسماً آخر أو اربط مقرراً بهذا القسم أولاً.
          </div>
        )}

        {/* Step 2: Upload Multiple PDFs / Select Existing Sources / Paste */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F]/50 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              2. مصادر الأسئلة (ارفع ملف أو ملفين PDF معاً أو اختر من المكتبة)
            </span>
            <label
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-xs font-bold ${
                running || extractingFiles ? 'opacity-50 pointer-events-none' : 'hover:opacity-90'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{extractingFiles ? 'جاري قراءة الملفات...' : 'رفع ملفات PDF / Word'}</span>
              <input
                type="file"
                multiple
                accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.csv,image/*"
                onChange={handleMultiFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {uploadedDocs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {uploadedDocs.map((doc) => (
                <span
                  key={doc.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C]/50 bg-[#C89B3C]/10 px-2.5 py-1 text-[11px] font-bold text-[#8A6518] dark:text-[#D4AF37]"
                >
                  <FileText className="w-3 h-3" />
                  <span className="max-w-[180px] truncate">{doc.name}</span>
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">
                    ({Math.round(doc.text.length / 1000)}ك)
                  </span>
                  {!running && (
                    <button
                      type="button"
                      onClick={() => setUploadedDocs((prev) => prev.filter((d) => d.id !== doc.id))}
                      className="text-rose-600 hover:text-rose-700"
                      aria-label="حذف الملف"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {eligibleSources.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
              {departmentId && filteredCourses.length === 0
                ? 'لا يوجد منهج أو خطة دراسية أو ملفات خاصة بهذا القسم حالياً.'
                : 'لا توجد ملفات أو منهج محفوظ لهذا المقرر في المكتبة حالياً — يمكنك رفع ملف PDF مباشرة أو لصق النص أدناه.'}
            </p>
          ) : (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                أو حدد من ملفات المكتبة الخاصة بهذا المقرر ({eligibleSources.length}):
              </p>
              <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {eligibleSources.map((s) => {
                  const checked = selectedSourceIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] cursor-pointer ${
                        checked
                          ? 'border-[#C89B3C] bg-[#C89B3C]/10 font-bold'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={running}
                        checked={checked}
                        onChange={(e) =>
                          setSelectedSourceIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                          )
                        }
                      />
                      <span className="truncate">{s.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <textarea
            rows={2}
            disabled={running}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="أو الصق النص هنا مباشرة..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
          />
        </div>

        {/* Step 3: Exam Count, Questions/Exam, Mix Distribution */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              عدد الامتحانات
            </label>
            <div className="flex flex-wrap gap-1">
              {[2, 5, 10, 15, 20, 30].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={running}
                  onClick={() => setExamCount(n)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border tabular-nums ${
                    examCount === n
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {n}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={30}
                disabled={running}
                value={examCount}
                onChange={(e) => setExamCount(Math.min(30, Math.max(1, Number(e.target.value) || 5)))}
                className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-center"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              أسئلة كل امتحان
            </label>
            <div className="flex flex-wrap gap-1">
              {[15, 20, 30, 50, 75, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={running}
                  onClick={() => setQuestionsPerExam(n)}
                  className={`px-2 py-1 rounded-lg text-xs font-bold border tabular-nums ${
                    questionsPerExam === n
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {n}
                </button>
              ))}
              <input
                type="number"
                min={5}
                max={150}
                disabled={running}
                value={questionsPerExam}
                onChange={(e) =>
                  setQuestionsPerExam(Math.min(150, Math.max(5, Number(e.target.value) || 20)))
                }
                className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-center"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              مدة كل امتحان (دقيقة)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              disabled={running}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Math.min(180, Math.max(5, Number(e.target.value) || 25)))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
            />
          </div>
        </div>

        {/* Mix mode selector */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            توزيع الأسئلة (صح وخطأ + اختر)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {MIX_MODES.map((m) => {
              const active = mixMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={running}
                  onClick={() => setMixMode(m.id)}
                  className={`rounded-xl border p-2.5 text-right transition-colors ${
                    active
                      ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                      : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]/60'
                  }`}
                >
                  <p className={`text-xs font-bold ${active ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                    {m.label}
                  </p>
                  <p className={`text-[10px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                    {m.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Publish Option */}
        {canManageExams && (
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              disabled={running}
              checked={publishOfficially}
              onChange={(e) => setPublishOfficially(e.target.checked)}
            />
            <span>نشر جميع الامتحانات رسمياً لطلاب الدبلومة (إلغاء التحديد يحفظها كامتحانات تدريب خاصة بك)</span>
          </label>
        )}

        {/* Error */}
        {batchError && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {batchError}
          </div>
        )}

        {/* Progress Bar */}
        {(running || progressStatus) && (
          <div className="rounded-xl border border-[#C89B3C]/40 bg-[#C89B3C]/[0.06] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-800 dark:text-slate-100">{progressStatus}</span>
              <span className="font-mono text-[#9A721C] dark:text-[#D4AF37] tabular-nums">
                {progressCurrent}/{progressTotal || examCount} ({pct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#C89B3C] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {/* Generated Exams Summary */}
        {results.length > 0 && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-2">
            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span className="tabular-nums">تم حفظ {results.length} امتحان بنجاح:</span>
            </p>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {results.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900/70 px-3 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{r.title}</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-300 shrink-0 tabular-nums">
                    {r.totalQuestions} سؤال ({r.tfCount} صح/خطأ · {r.mcqCount} اختر)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            الإجمالي المتوقع: <strong className="text-slate-900 dark:text-white">{examCount} امتحانات · {totalPlannedQuestions} سؤال</strong>
          </span>
          <div className="flex items-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={() => {
                  stopRequestedRef.current = true;
                  setProgressStatus('جاري الإيقاف بعد انتهاء الامتحان الحالي...');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-4 py-2 text-xs font-bold"
              >
                <Square className="w-3.5 h-3.5" />
                <span>إيقاف وحفظ ما تم</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  {results.length > 0 ? 'عرض الامتحانات الآن' : 'إغلاق'}
                </button>
                <button
                  type="button"
                  disabled={extractingFiles}
                  onClick={() => void handleStartBatch()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-5 py-2 text-xs font-bold disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>ابدأ توليد {examCount} امتحانات الآن</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
