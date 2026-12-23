import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Layers,
  MessageSquare,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Shuffle,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import {
  ALL_GRADES,
  COGNITIVE_SKILLS,
  QUESTION_TYPES,
  SUBJECTS,
  type AiAuditIssue,
  type PinnedLessonFaq,
  type PlatformSettings,
  type QuestionBankItem,
  type QuestionItem,
  type StudentQuestion,
} from '../types';
import {
  answerStudentQuestion,
  computeTextSimilarity,
  deleteQuestionBankItemById,
  makeId,
  markStudentQuestionConverted,
  savePinnedLessonFaqsToSettings,
  saveQuestionBankItem,
} from '../services/platformService';
import type { CurriculumEntry } from '../types/curriculum';
import { GoogleAiAuditPanel } from './GoogleAIAssistantBar';

interface QuestionBankViewProps {
  questionBank: QuestionBankItem[];
  studentQuestions?: StudentQuestion[];
  curriculumEntries?: CurriculumEntry[];
  subjects?: string[];
  settings?: PlatformSettings;
  subAction?: string;
  subActionNonce?: number;
  onRefresh: () => Promise<void>;
  onSendQuestionsToExamFactory: (questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>, suggestedTitle?: string) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  questionBank,
  studentQuestions = [],
  curriculumEntries = [],
  subjects,
  settings,
  subAction,
  subActionNonce,
  onRefresh,
  onSendQuestionsToExamFactory,
  notify,
}) => {
  const subjectOptions = subjects && subjects.length > 0 ? subjects : SUBJECTS;
  const [bankTab, setBankTab] = useState<'bank' | 'inbox'>('bank');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [aiDraftMeta, setAiDraftMeta] = useState<
    Record<
      string,
      {
        prompt: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }
    >
  >({});
  const [busyQId, setBusyQId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [filterSkill, setFilterSkill] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState('');
  const [filterUsage, setFilterUsage] = useState<'all' | 'unused' | 'used' | 'starred' | 'needs_review'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Manual Add Question State
  const [showAddForm, setShowAddForm] = useState(false);
  const [qbSubject, setQbSubject] = useState<string>(SUBJECTS[0]);
  const [qbGrade, setQbGrade] = useState<string>('الصف الأول الإعدادي');
  const [qbUnit, setQbUnit] = useState('');
  const [qbLesson, setQbLesson] = useState('');
  const [qbSkill, setQbSkill] = useState<string>(COGNITIVE_SKILLS[0]);
  const [qbType, setQbType] = useState<string>(QUESTION_TYPES[0]);
  const [qbDifficulty, setQbDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [qbPrompt, setQbPrompt] = useState('');
  const [qbOptionsText, setQbOptionsText] = useState('');
  const [qbAnswer, setQbAnswer] = useState('');
  const [qbExplanation, setQbExplanation] = useState('');
  const [saving, setSaving] = useState(false);

  // Bulk AI Extractor, CSV Import & Duplicate Scanner
  const [showExtractBox, setShowExtractBox] = useState(false);
  const [extractRawText, setExtractRawText] = useState('');
  const [extractSubject, setExtractSubject] = useState<string>(SUBJECTS[0]);
  const [extractGrade, setExtractGrade] = useState<string>('الصف الأول الإعدادي');
  const [selectedCurriculumId, setSelectedCurriculumId] = useState('');
  const [extractingBulk, setExtractingBulk] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const approvedCurriculumEntries = useMemo(
    () =>
      curriculumEntries.filter(
        (c) => c.status === 'معتمد' || c.approvalStatus === 'approved' || c.approvedForOutputs
      ),
    [curriculumEntries]
  );
  const selectedCurriculumEntry = useMemo(
    () => approvedCurriculumEntries.find((c) => c.id === selectedCurriculumId) || null,
    [approvedCurriculumEntries, selectedCurriculumId]
  );

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'inbox') {
      setBankTab('inbox');
    } else if (subAction === 'needs_review') {
      setBankTab('bank');
      setFilterUsage('needs_review');
    } else if (subAction === 'bank') {
      setBankTab('bank');
      setFilterUsage('all');
    }
  }, [subAction, subActionNonce]);

  // Near-duplicate check when typing a new question
  const similarExisting = useMemo(() => {
    if (qbPrompt.trim().length < 10) return [];
    return questionBank
      .map((item) => ({ item, score: computeTextSimilarity(qbPrompt, item.prompt) }))
      .filter((x) => x.score >= 0.6)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [qbPrompt, questionBank]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questionBank.filter((item) => {
      if (filterSubject && item.subject !== filterSubject) return false;
      if (filterGrade && item.grade !== filterGrade) return false;
      if (filterSkill && (item.skill || '') !== filterSkill) return false;
      if (filterDifficulty && item.difficulty !== filterDifficulty) return false;
      if (filterUsage === 'unused' && (item.usageCount || 0) > 0) return false;
      if (filterUsage === 'used' && (item.usageCount || 0) === 0) return false;
      if (filterUsage === 'starred' && !item.isStarred) return false;
      if (filterUsage === 'needs_review' && item.clarityFlag !== 'needs_review' && item.clarityFlag !== 'ambiguous')
        return false;

      if (q) {
        const hay = `${item.prompt} ${item.correctAnswer} ${item.unit || ''} ${item.lesson || ''} ${
          item.skill || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [questionBank, search, filterSubject, filterGrade, filterSkill, filterDifficulty, filterUsage]);

  const unusedCount = useMemo(
    () => questionBank.filter((q) => (q.usageCount || 0) === 0).length,
    [questionBank]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleStar = async (item: QuestionBankItem) => {
    await saveQuestionBankItem({ ...item, isStarred: !item.isStarred });
    await onRefresh();
  };

  const handleToggleApprove = async (item: QuestionBankItem) => {
    const nextApproved = !(item.isApproved !== false);
    await saveQuestionBankItem({
      ...item,
      isApproved: nextApproved,
      clarityFlag: nextApproved ? 'clear' : 'needs_review',
    });
    await onRefresh();
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qbPrompt.trim() || !qbAnswer.trim()) return;
    setSaving(true);
    try {
      await saveQuestionBankItem({
        id: makeId('qb'),
        prompt: qbPrompt.trim(),
        type: qbType,
        options: qbOptionsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        correctAnswer: qbAnswer.trim(),
        explanation: qbExplanation.trim(),
        grade: qbGrade,
        subject: qbSubject,
        unit: qbUnit.trim(),
        lesson: qbLesson.trim(),
        skill: qbSkill,
        points: 1,
        difficulty: qbDifficulty,
        sourceTitle: 'إضافة يدوية متقدمة',
        usageCount: 0,
        usedInExamIds: [],
        isApproved: true,
        clarityFlag: 'clear',
        ...(selectedCurriculumEntry
          ? {
              academicYear: selectedCurriculumEntry.academicYear,
              curriculumId: selectedCurriculumEntry.id,
              curriculumVersionId: selectedCurriculumEntry.activeVersionNumber,
              curriculumSourceIds: (selectedCurriculumEntry.sources || []).map((s) => s.id),
            }
          : {}),
        createdAt: new Date().toISOString(),
      });
      setQbPrompt('');
      setQbOptionsText('');
      setQbAnswer('');
      setQbExplanation('');
      setShowAddForm(false);
      notify('success', 'تم حفظ السؤال في بنك الأسئلة المتطور.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSendSelectedToFactory = () => {
    const picked = questionBank.filter((q) => selectedIds.includes(q.id));
    if (picked.length === 0) return;
    onSendQuestionsToExamFactory(
      picked.map((q) => ({
        ...q,
        explanation: q.explanation || '',
      })),
      `امتحان مختار من بنك الأسئلة (${picked.length} سؤال)`
    );
  };

  const handleBuildFromUnused = () => {
    const pool = filtered.filter((q) => (q.usageCount || 0) === 0);
    const chosen = (pool.length > 0 ? pool : filtered).slice(0, 15);
    if (chosen.length === 0) {
      notify('error', 'لا توجد أسئلة مطابقة لتكوين الامتحان.');
      return;
    }
    onSendQuestionsToExamFactory(
      chosen.map((q) => ({
        ...q,
        explanation: q.explanation || '',
      })),
      `امتحان من أسئلة غير مستخدمة (${chosen[0].subject})`
    );
  };

  const duplicatePairs = useMemo(() => {
    const pairs: Array<{ a: QuestionBankItem; b: QuestionBankItem; score: number }> = [];
    const pool = filtered.slice(0, 120);
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const score = computeTextSimilarity(pool[i].prompt, pool[j].prompt);
        if (score >= 0.72) {
          pairs.push({ a: pool[i], b: pool[j], score });
        }
      }
    }
    return pairs.slice(0, 20);
  }, [filtered]);

  const handleBulkExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (extractRawText.trim().length < 20) {
      notify('error', 'الصق نصاً لا يقل عن 20 حرفاً لاستخراج الأسئلة.');
      return;
    }
    setExtractingBulk(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/extract-questions-from-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          rawText: extractRawText.trim(),
          subject: extractSubject,
          grade: extractGrade,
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
        notify('error', formatUserError(data.error, 'تعذر استخراج أسئلة من النص.'));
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
          grade: extractGrade,
          subject: extractSubject,
          lesson: q.lesson || '',
          skill: q.skill || 'الفهم والاستيعاب',
          points: q.points || 1,
          difficulty: q.difficulty || 'medium',
          sourceTitle: 'استخراج ذكي من نص خارجي',
          ...(selectedCurriculumEntry
            ? {
                academicYear: selectedCurriculumEntry.academicYear,
                curriculumId: selectedCurriculumEntry.id,
                curriculumVersionId: selectedCurriculumEntry.activeVersionNumber,
                curriculumSourceIds: (selectedCurriculumEntry.sources || []).map((s) => s.id),
              }
            : {}),
          createdAt: new Date().toISOString(),
        });
      }
      notify('success', `تم استخراج وحفظ ${data.questions.length} سؤالاً بنجاح في بنك الأسئلة.`);
      setExtractRawText('');
      setShowExtractBox(false);
      await onRefresh();
    } catch {
      notify('error', 'فشل الاتصال بخدمة استخراج الأسئلة.');
    } finally {
      setExtractingBulk(false);
    }
  };

  const handleExportCsv = () => {
    const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = [
      ['المادة', 'الصف', 'الوحدة', 'الدرس', 'النوع', 'الصعوبة', 'المهارة', 'السؤال', 'الاختيارات', 'الإجابة الصحيحة', 'الشرح'].join(','),
      ...filtered.map((q) =>
        [
          esc(q.subject),
          esc(q.grade),
          esc(q.unit || ''),
          esc(q.lesson || ''),
          esc(q.type),
          esc(q.difficulty),
          esc(q.skill || ''),
          esc(q.prompt),
          esc((q.options || []).join(' | ')),
          esc(q.correctAnswer),
          esc(q.explanation || ''),
        ].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `question-bank-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', `تم تصدير ${filtered.length} سؤالاً إلى ملف CSV.`);
  };

  const handleImportCsv = async (file: File) => {
    try {
      const text = await file.text();
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        notify('error', 'ملف CSV فارغ أو لا يحتوي على صفوف بيانات.');
        return;
      }
      const parseLine = (line: string): string[] => {
        const cols: string[] = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === ',' && !inQuotes) {
            cols.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        cols.push(cur.trim());
        return cols;
      };

      let imported = 0;
      for (const row of lines.slice(1)) {
        const cols = parseLine(row);
        if (cols.length < 10 || !cols[7] || !cols[9]) continue;
        await saveQuestionBankItem({
          id: makeId('qb'),
          subject: cols[0] || SUBJECTS[0],
          grade: cols[1] || 'الصف الأول الإعدادي',
          unit: cols[2] || '',
          lesson: cols[3] || '',
          type: cols[4] || QUESTION_TYPES[0],
          difficulty: cols[5] === 'easy' || cols[5] === 'hard' ? cols[5] : 'medium',
          skill: cols[6] || COGNITIVE_SKILLS[0],
          prompt: cols[7],
          options: cols[8] ? cols[8].split('|').map((s) => s.trim()).filter(Boolean) : [],
          correctAnswer: cols[9],
          explanation: cols[10] || '',
          points: 1,
          sourceTitle: 'استيراد CSV',
          createdAt: new Date().toISOString(),
        });
        imported++;
      }
      notify('success', `تم استيراد ${imported} سؤالاً إلى بنك الأسئلة.`);
      await onRefresh();
    } catch {
      notify('error', 'تعذر قراءة ملف CSV. تأكد من التنسيق الصحيح.');
    }
  };

  const applyBankAuditFix = async (issue: AiAuditIssue) => {
    const target = questionBank.find((q) => q.id === issue.targetId);
    if (!target) return;
    await saveQuestionBankItem({
      ...target,
      prompt: issue.patchedPrompt || target.prompt,
      correctAnswer: issue.patchedCorrectAnswer || target.correctAnswer,
      explanation: issue.patchedExplanation || target.explanation,
      options: issue.patchedOptions?.length ? issue.patchedOptions : target.options,
      clarityFlag: 'clear',
      isApproved: true,
    });
    await onRefresh();
  };

  const applyAllBankAuditFixes = async (issues: AiAuditIssue[]) => {
    for (const iss of issues) {
      const target = questionBank.find((q) => q.id === iss.targetId);
      if (!target) continue;
      await saveQuestionBankItem({
        ...target,
        prompt: iss.patchedPrompt || target.prompt,
        correctAnswer: iss.patchedCorrectAnswer || target.correctAnswer,
        explanation: iss.patchedExplanation || target.explanation,
        options: iss.patchedOptions?.length ? iss.patchedOptions : target.options,
        clarityFlag: 'clear',
        isApproved: true,
      });
    }
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Section Switcher */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setBankTab('bank')}
          className={`px-4 py-2 rounded-lg text-xs font-black transition-colors ${
            bankTab === 'bank'
              ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          بنك الأسئلة ({questionBank.length})
        </button>
        <button
          type="button"
          onClick={() => setBankTab('inbox')}
          className={`px-4 py-2 rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 ${
            bankTab === 'inbox'
              ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>
            صندوق اسأل الأستاذ ({studentQuestions.filter((q) => q.status === 'open').length} جديدة)
          </span>
        </button>
      </div>

      {bankTab === 'inbox' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
          <div>
            <h3 className="text-base font-display font-bold text-[#0A192F] dark:text-white">
              صندوق استفسارات وأسئلة الطلاب (اسأل الأستاذ)
            </h3>
            <p className="text-xs text-slate-500">
              أجب عن أسئلة الطلاب أو دع مساعد جوجل يصيغ الرد ويحوّل الفكرة لسؤال جديد في البنك بنقرة واحدة
            </p>
          </div>
          {studentQuestions.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-10">لم يرسل الطلاب استفسارات بعد.</p>
          ) : (
            <div className="space-y-4">
              {studentQuestions
                .slice()
                .sort((a, b) => (a.status === 'open' ? -1 : 1) || b.createdAt.localeCompare(a.createdAt))
                .map((sq) => {
                  const replyVal = replyDrafts[sq.id] ?? sq.teacherAnswer ?? '';
                  const practiceMeta = aiDraftMeta[sq.id];
                  return (
                    <div
                      key={sq.id}
                      className={`p-4 rounded-2xl border space-y-3 ${
                        sq.status === 'open'
                          ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/15'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-black text-[#0A192F] dark:text-white">
                          {sq.studentName} · {sq.grade} · {sq.subject} {sq.lesson ? `(${sq.lesson})` : ''}
                        </span>
                        <span
                          className={`font-black ${
                            sq.status === 'open' ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-600'
                          }`}
                        >
                          {sq.status === 'open' ? 'بانتظار الرد' : 'تمت الإجابة ✓'}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
                        {sq.questionText}
                      </p>

                      {sq.imageDataUrl && (
                        <img
                          src={sq.imageDataUrl}
                          alt="صورة سؤال الطالب"
                          className="max-h-56 rounded-xl border border-slate-200 dark:border-slate-700"
                        />
                      )}

                      <textarea
                        rows={3}
                        value={replyVal}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [sq.id]: e.target.value }))}
                        placeholder="اكتب رد الأستاذ التوضيحي للطالب أو استخدم صياغة جوجل الذكية..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs font-bold"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyQId === sq.id}
                          onClick={async () => {
                            setBusyQId(sq.id);
                            try {
                              const headers = await getAuthHeader();
                              const resp = await fetch('/api/ai/answer-student-question', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', ...headers },
                                body: JSON.stringify({
                                  subject: sq.subject,
                                  grade: sq.grade,
                                  lesson: sq.lesson,
                                  questionText: sq.questionText,
                                }),
                              });
                              const data = await safeParseJsonResponse<{
                                clearAnswer?: string;
                                keyPoint?: string;
                                practiceQuestion?: {
                                  prompt: string;
                                  options: string[];
                                  correctAnswer: string;
                                  explanation: string;
                                };
                                error?: string;
                              }>(resp);
                              if (!resp.ok) throw new Error(data.error || 'تعذر تجهيز الرد.');
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [sq.id]: `${data.clearAnswer || ''}\n\nالقاعدة الذهبية: ${data.keyPoint || ''}`,
                              }));
                              if (data.practiceQuestion) {
                                setAiDraftMeta((prev) => ({ ...prev, [sq.id]: data.practiceQuestion! }));
                              }
                              notify('success', 'تم تجهيز رد ذكي + سؤال تدريبي جاهز للحفظ!');
                            } catch (err) {
                              notify('error', formatUserError(err, 'فشل التجهيز الذكي.'));
                            } finally {
                              setBusyQId(null);
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl border border-[#C89B3C] text-xs font-black text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#C89B3C]" />
                          تجهيز رد ذكي بالذكاء الاصطناعي
                        </button>

                        <button
                          type="button"
                          disabled={!replyVal.trim() || busyQId === sq.id}
                          onClick={async () => {
                            setBusyQId(sq.id);
                            try {
                              await answerStudentQuestion(sq, replyVal);
                              notify('success', `تم إرسال الرد لبوابة الطالب ${sq.studentName}.`);
                              await onRefresh();
                            } finally {
                              setBusyQId(null);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black disabled:opacity-50 flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          إرسال الرد للطالب
                        </button>

                        {!sq.convertedToBank && (
                          <button
                            type="button"
                            onClick={async () => {
                              await saveQuestionBankItem({
                                id: makeId('qb'),
                                prompt: practiceMeta?.prompt || sq.questionText,
                                type: practiceMeta?.options?.length ? 'اختر الإجابة الصحيحة' : 'أسئلة مقالية',
                                options: practiceMeta?.options || [],
                                correctAnswer: practiceMeta?.correctAnswer || replyVal.trim() || 'راجع شرح المعلم',
                                explanation: practiceMeta?.explanation || replyVal.trim(),
                                grade: sq.grade,
                                subject: sq.subject,
                                lesson: sq.lesson || 'استفسارات الطلاب',
                                skill: 'الفهم والاستيعاب',
                                points: 1,
                                difficulty: 'medium',
                                sourceTitle: `سؤال من الطالب ${sq.studentName}`,
                                createdAt: new Date().toISOString(),
                              });
                              await markStudentQuestionConverted(sq.id);
                              notify('success', 'تم تحويل السؤال وإجابته إلى بنك الأسئلة!');
                              await onRefresh();
                            }}
                            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black flex items-center gap-1.5"
                          >
                            <Database className="w-3.5 h-3.5" />
                            تحويل لبنك الأسئلة
                          </button>
                        )}

                        {settings && (() => {
                          const existingFaqs: PinnedLessonFaq[] = settings.pinnedLessonFaqs || [];
                          const isPinned = existingFaqs.some((f) => f.id === `faq_${sq.id}`);
                          return (
                            <button
                              type="button"
                              disabled={busyQId === sq.id}
                              onClick={async () => {
                                const answerText = replyVal.trim() || sq.teacherAnswer?.trim() || '';
                                if (!isPinned && !answerText) {
                                  notify('error', 'اكتب أو جهز الرد أولاً قبل التثبيت كسؤال شائع للدرس.');
                                  return;
                                }
                                setBusyQId(sq.id);
                                try {
                                  const nextFaqs = isPinned
                                    ? existingFaqs.filter((f) => f.id !== `faq_${sq.id}`)
                                    : [
                                        {
                                          id: `faq_${sq.id}`,
                                          sourceQuestionId: sq.id,
                                          lessonTitle: sq.lesson || 'عام',
                                          subject: sq.subject,
                                          grade: sq.grade,
                                          questionText: sq.questionText,
                                          answerText: answerText,
                                          studentName: sq.studentName,
                                          pinnedAt: new Date().toISOString(),
                                        },
                                        ...existingFaqs,
                                      ];
                                  if (!isPinned && sq.status === 'open') {
                                    await answerStudentQuestion(sq, answerText);
                                  }
                                  await savePinnedLessonFaqsToSettings(nextFaqs);
                                  notify(
                                    isPinned ? 'info' : 'success',
                                    isPinned
                                      ? 'تم إلغاء تثبيت السؤال من ركن الأسئلة الشائعة.'
                                      : 'تم تثبيت السؤال وإجابته في ركن الأسئلة الشائعة لجميع طلاب الدرس!'
                                  );
                                  await onRefresh();
                                } catch (err) {
                                  notify('error', formatUserError(err, 'تعذر تحديث الأسئلة الشائعة للدرس.'));
                                } finally {
                                  setBusyQId(null);
                                }
                              }}
                              className={`px-3.5 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 whitespace-nowrap ${
                                isPinned
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                  : 'border-[#C89B3C]/60 bg-[#C89B3C]/10 text-[#0A192F] dark:text-[#D4AF37]'
                              }`}
                            >
                              {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                              <span>{isPinned ? 'مثبت بالأسئلة الشائعة ✓ (إلغاء)' : 'تثبيت كسؤال شائع للدرس'}</span>
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold">
            بنك الأسئلة المتطور (<span className="tabular-nums">{questionBank.length}</span>)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {unusedCount} سؤالاً لم يُستخدم بعد · كشف الأسئلة المتشابهة تلقائياً · قياس دقة وصعوبة كل سؤال
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportCsv(file);
              e.target.value = '';
            }}
          />
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleSendSelectedToFactory}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              <span>نقل {selectedIds.length} سؤالاً لمصنع الامتحانات</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowExtractBox((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 text-amber-900 dark:text-amber-300 px-3 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>استخراج أسئلة من نص</span>
          </button>
          <button
            type="button"
            onClick={() => setShowDuplicates((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>كشف التكرارات ({duplicatePairs.length})</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير CSV</span>
          </button>
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد CSV</span>
          </button>
          <button
            type="button"
            onClick={handleBuildFromUnused}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-amber-800 dark:text-amber-300 px-3.5 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>تكوين امتحان من غير المستخدمة</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>{showAddForm ? 'إغلاق نموذج الإضافة' : 'إضافة سؤال مصنف'}</span>
          </button>
        </div>
      </div>

      {/* Google AI Bulk Question Extractor */}
      {showExtractBox && (
        <form
          onSubmit={handleBulkExtract}
          className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                <span>استخراج الأسئلة تلقائياً من امتحان سابق أو كتاب خارجي</span>
              </h3>
              <p className="text-xs text-slate-500">
                الصق نص الأسئلة وسيستخرجها مساعد جوجل بالخيارات والإجابة النموذجية ويحفظها في البنك
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={extractSubject}
                onChange={(e) => setExtractSubject(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              >
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={extractGrade}
                onChange={(e) => setExtractGrade(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              >
                {ALL_GRADES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>
          {approvedCurriculumEntries.length > 0 && (
            <div className="text-xs">
              <select
                value={selectedCurriculumId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedCurriculumId(id);
                  const entry = approvedCurriculumEntries.find((c) => c.id === id);
                  if (entry) {
                    setExtractSubject(entry.subject);
                    setExtractGrade(entry.grade);
                    if (!extractRawText.trim() && entry.extractedText) {
                      setExtractRawText(entry.extractedText.slice(0, 6000));
                    }
                  }
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="">ربط الأسئلة المستخرجة بدرس من مركز المناهج (اختياري)</option>
                {approvedCurriculumEntries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.academicYear} · {c.educationSystem} · {c.grade} · {c.lesson}
                  </option>
                ))}
              </select>
            </div>
          )}
          <textarea
            rows={4}
            required
            value={extractRawText}
            onChange={(e) => setExtractRawText(e.target.value)}
            placeholder="الصق هنا نص امتحان سابق أو أسئلة كتاب..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowExtractBox(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={extractingBulk}
              className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-bold disabled:opacity-60"
            >
              {extractingBulk ? 'جاري الاستخراج والحفظ...' : 'استخراج وحفظ في البنك'}
            </button>
          </div>
        </form>
      )}

      {/* Duplicate Questions Scanner */}
      {showDuplicates && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/15 p-5 space-y-3">
          <h3 className="text-sm font-bold text-amber-900 dark:text-amber-300">
            نتائج فحص الأسئلة المتشابهة أو المكررة ({duplicatePairs.length})
          </h3>
          {duplicatePairs.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد أسئلة مكررة بنسبة عالية ضمن القائمة الحالية.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {duplicatePairs.map((pair, idx) => (
                <div
                  key={`${pair.a.id}_${pair.b.id}_${idx}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <p className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      تطابق {Math.round(pair.score * 100)}%
                    </p>
                    <p className="truncate">1) {pair.a.prompt}</p>
                    <p className="truncate text-slate-500">2) {pair.b.prompt}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteQuestionBankItemById(pair.b.id);
                      notify('info', 'تم حذف النسخة المكررة.');
                      await onRefresh();
                    }}
                    className="rounded-lg border border-red-300 dark:border-red-800 text-red-600 px-3 py-1.5 font-semibold whitespace-nowrap"
                  >
                    حذف النسخة الثانية
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Google AI Question Bank Auditor */}
      {filtered.length > 0 && (
        <GoogleAiAuditPanel
          mode="question_bank"
          title="بنك الأسئلة المصفّى"
          subject={filterSubject || filtered[0]?.subject}
          grade={filterGrade || filtered[0]?.grade}
          items={filtered.slice(0, 25).map((q) => ({
            id: q.id,
            type: q.type,
            prompt: q.prompt,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
          }))}
          onApplyIssueFix={(issue) => void applyBankAuditFix(issue)}
          onApplyAllFixes={(issues) => void applyAllBankAuditFixes(issues)}
          notify={notify}
          compactLabel={`تدقيق أسئلة البنك المصفاة (${Math.min(filtered.length, 25)} سؤال) عبر مساعد جوجل`}
        />
      )}

      {/* Add Question Form with Live Similarity Check */}
      {showAddForm && (
        <form
          onSubmit={handleAddQuestion}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <select
              value={qbSubject}
              onChange={(e) => setQbSubject(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              {subjectOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={qbGrade}
              onChange={(e) => setQbGrade(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              {ALL_GRADES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <input
              type="text"
              value={qbUnit}
              onChange={(e) => setQbUnit(e.target.value)}
              placeholder="الوحدة..."
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="text"
              value={qbLesson}
              onChange={(e) => setQbLesson(e.target.value)}
              placeholder="الدرس..."
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select
              value={qbType}
              onChange={(e) => setQbType(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              {QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select
              value={qbSkill}
              onChange={(e) => setQbSkill(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              {COGNITIVE_SKILLS.map((sk) => (
                <option key={sk} value={sk}>{sk}</option>
              ))}
            </select>
            <select
              value={qbDifficulty}
              onChange={(e) => setQbDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              <option value="easy">سهل</option>
              <option value="medium">متوسط</option>
              <option value="hard">متقدم / صعب</option>
            </select>
          </div>

          {approvedCurriculumEntries.length > 0 && (
            <select
              value={selectedCurriculumId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedCurriculumId(id);
                const entry = approvedCurriculumEntries.find((c) => c.id === id);
                if (entry) {
                  setQbSubject(entry.subject);
                  setQbGrade(entry.grade);
                  setQbUnit(entry.unit);
                  setQbLesson(entry.lesson);
                }
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">ربط السؤال بدرس معتمد من مركز المناهج (اختياري)</option>
              {approvedCurriculumEntries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.academicYear} · {c.educationSystem} · {c.grade} · {c.lesson}
                </option>
              ))}
            </select>
          )}

          <textarea
            required
            rows={2}
            value={qbPrompt}
            onChange={(e) => setQbPrompt(e.target.value)}
            placeholder="نص السؤال..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
          />

          {similarExisting.length > 0 && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 p-3 text-xs space-y-1">
              <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>تنبيه: توجد أسئلة مشابهة في البنك بنسبة تشابه مرتفعة</span>
              </p>
              {similarExisting.map((sim) => (
                <p key={sim.item.id} className="text-slate-600 dark:text-slate-300 truncate">
                  • ({Math.round(sim.score * 100)}%) {sim.item.prompt}
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <textarea
              rows={2}
              value={qbOptionsText}
              onChange={(e) => setQbOptionsText(e.target.value)}
              placeholder="الاختيارات (اختيار في كل سطر، إن وجدت)..."
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
            />
            <div className="space-y-2">
              <input
                type="text"
                required
                value={qbAnswer}
                onChange={(e) => setQbAnswer(e.target.value)}
                placeholder="الإجابة النموذجية الصحيحة *"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="text"
                value={qbExplanation}
                onChange={(e) => setQbExplanation(e.target.value)}
                placeholder="التوضيح التربوي (اختياري)..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ السؤال في البنك'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في نص السؤال أو الدرس أو المهارة..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
          />
        </div>
        <select
          value={filterSubject}
          onChange={(e) => setFilterSubject(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
        >
          <option value="">كل المواد</option>
          {subjectOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={filterGrade}
          onChange={(e) => setFilterGrade(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
        >
          <option value="">كل الصفوف</option>
          {ALL_GRADES.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <select
          value={filterSkill}
          onChange={(e) => setFilterSkill(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
        >
          <option value="">كل المهارات</option>
          {COGNITIVE_SKILLS.map((sk) => (
            <option key={sk} value={sk}>{sk}</option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={filterDifficulty}
            onChange={(e) => setFilterDifficulty(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2"
          >
            <option value="">المستوى</option>
            <option value="easy">سهل</option>
            <option value="medium">متوسط</option>
            <option value="hard">صعب</option>
          </select>
          <select
            value={filterUsage}
            onChange={(e) => setFilterUsage(e.target.value as typeof filterUsage)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2"
          >
            <option value="all">الكل</option>
            <option value="unused">غير مستخدمة</option>
            <option value="used">مستخدمة سابقاً</option>
            <option value="starred">المفضلة</option>
            <option value="needs_review">يحتاج مراجعة</option>
          </select>
        </div>
      </div>

      {/* Question Cards List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center text-sm text-slate-400">
            لا توجد أسئلة مطابقة للتصفية الحالية.
          </div>
        ) : (
          filtered.map((q) => {
            const passRate =
              q.attemptCount && q.attemptCount > 0
                ? Math.round(((q.correctCount || 0) / q.attemptCount) * 100)
                : null;
            const checked = selectedIds.includes(q.id);
            return (
              <div
                key={q.id}
                className={`rounded-2xl border p-4 bg-white dark:bg-[#0D1B30] transition-colors ${
                  checked
                    ? 'border-[#C89B3C]'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-3 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(q.id)}
                      className="mt-1 accent-[#0A192F]"
                    />
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white leading-relaxed">
                        {q.prompt}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {q.type} · {q.subject} · {q.grade}
                        {q.lesson ? ` · ${q.lesson}` : ''} · {q.skill || 'الفهم والاستيعاب'} ·{' '}
                        {q.difficulty === 'easy' ? 'سهل' : q.difficulty === 'hard' ? 'صعب' : 'متوسط'}
                      </p>
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                        الإجابة: {q.correctAnswer}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1 tabular-nums">
                        <span>مرات الاستخدام: {q.usageCount || 0}</span>
                        {passRate !== null && (
                          <span
                            className={
                              passRate < 30
                                ? 'text-red-600 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            نسبة الإجابة الصحيحة: {passRate}% ({q.attemptCount} محاولة)
                          </span>
                        )}
                        {q.clarityFlag === 'needs_review' && (
                          <span className="text-amber-600 font-semibold">يحتاج مراجعة صياغة</span>
                        )}
                        {q.curriculumId && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                            منهج معتمد{q.curriculumVersionId ? ` v${q.curriculumVersionId}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleStar(q)}
                      className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        q.isStarred ? 'text-[#C89B3C]' : 'text-slate-400'
                      }`}
                      title="تمييز كمفضل"
                    >
                      <Star className="w-4 h-4" fill={q.isStarred ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleApprove(q)}
                      className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        q.isApproved !== false ? 'text-emerald-600' : 'text-amber-500'
                      }`}
                      title={q.isApproved !== false ? 'سؤال معتمد وواضح' : 'تم وسمه للمراجعة'}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteQuestionBankItemById(q.id);
                        notify('info', 'تم حذف السؤال من البنك.');
                        await onRefresh();
                      }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
    </div>
  );
};
