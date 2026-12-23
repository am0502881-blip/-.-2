import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  FileDown,
  GitCompare,
  HeartPulse,
  Home,
  Loader2,
  MessageCircle,
  Mic,
  Plus,
  X,
} from 'lucide-react';
import { copyTextSafely } from '../lib/clipboard';
import {
  buildLessonPrepPlan,
  buildTimelinePosterPage,
  compareLessonVersions,
  exportRemedialSheetPdf,
  extractTimelineAndComparisons,
} from '../lib/lessonPackEnhancers';
import type { EssayAppendixItem } from '../lib/lessonPackExporters';
import { makeId, saveExamWithSealedAnswerKey } from '../services/platformService';
import type { Exam, QuestionItem } from '../types';
import type { PosterDeckBlueprint, PosterPage } from '../types/poster';

export type ChainTabId = 'prep' | 'oral' | 'homework' | 'remedial' | 'timeline' | 'diff';

interface LessonChainStudioDrawerProps {
  open: boolean;
  initialTab?: ChainTabId;
  onClose: () => void;
  title: string;
  stage: string;
  grade: string;
  subject: string;
  unit?: string;
  lesson?: string;
  teacherName: string;
  rawText: string;
  blueprint?: PosterDeckBlueprint;
  essayAppendix: EssayAppendixItem[];
  examQuestions: QuestionItem[];
  onAppendPosterPage: (page: PosterPage, extraSourceText?: string) => Promise<void>;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const LessonChainStudioDrawer: React.FC<LessonChainStudioDrawerProps> = ({
  open,
  initialTab = 'prep',
  onClose,
  title,
  stage,
  grade,
  subject,
  unit,
  lesson,
  teacherName,
  rawText,
  blueprint,
  essayAppendix,
  examQuestions,
  onAppendPosterPage,
  notify,
}) => {
  const [tab, setTab] = useState<ChainTabId>(initialTab);
  const [oralIdx, setOralIdx] = useState(0);
  const [oralShowAns, setOralShowAns] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  // Homework
  const [savingHw, setSavingHw] = useState(false);

  // Remedial
  const [selectedWeakKeys, setSelectedWeakKeys] = useState<number[]>([]);
  const [exportingRemedial, setExportingRemedial] = useState(false);

  // Timeline
  const [appendingTimeline, setAppendingTimeline] = useState(false);

  // Diff
  const [newVersionText, setNewVersionText] = useState('');
  const [appendingDiff, setAppendingDiff] = useState(false);

  const prepPlan = useMemo(
    () =>
      buildLessonPrepPlan({
        title,
        subject,
        grade,
        rawText,
        blueprint,
        essayAppendix,
      }),
    [title, subject, grade, rawText, blueprint, essayAppendix]
  );

  const oralItems = useMemo(() => {
    const fromExam = examQuestions.map((q) => ({
      prompt: q.prompt,
      answer: q.correctAnswer || 'راجع الشرح.',
      category: q.type || 'سؤال',
    }));
    const fromEssay = essayAppendix.map((it) => ({
      prompt: it.prompt,
      answer: it.answer,
      category: it.category,
    }));
    return [...fromEssay, ...fromExam];
  }, [examQuestions, essayAppendix]);

  const homeworkItems = useMemo(() => {
    if (essayAppendix.length >= 4) return essayAppendix.slice(0, 8);
    return examQuestions.slice(0, 6).map((q) => ({
      category: 'سؤال وتطبيق' as const,
      prompt: q.prompt,
      answer: q.correctAnswer || '—',
    }));
  }, [essayAppendix, examQuestions]);

  const homeworkWhatsappText = useMemo(() => {
    const lines = [
      `📝 *واجب درس: ${title}*`,
      `🎓 ${subject} — ${grade}`,
      '',
      ...homeworkItems.map((it, idx) => `${idx + 1}. ${it.prompt}`),
      '',
      'أجب عن الأسئلة في الكراسة أو عبر المنصة قبل الحصة القادمة 🌟',
    ];
    return lines.join('\n');
  }, [title, subject, grade, homeworkItems]);

  const { timeline, comparisons } = useMemo(
    () => extractTimelineAndComparisons(rawText),
    [rawText]
  );

  const diffResult = useMemo(
    () => (newVersionText.trim().length >= 10 ? compareLessonVersions(rawText, newVersionText) : null),
    [rawText, newVersionText]
  );

  if (!open) return null;

  const toggleWeak = (idx: number) => {
    setSelectedWeakKeys((prev) =>
      prev.includes(idx) ? prev.filter((k) => k !== idx) : [...prev, idx]
    );
  };

  const handleSaveHomeworkDraft = async () => {
    if (homeworkItems.length === 0) {
      notify?.('info', 'لا توجد أسئلة كافية لتكوين واجب منزلي.');
      return;
    }
    setSavingHw(true);
    try {
      const now = new Date().toISOString();
      const hwId = makeId('hw');
      const hwQuestions: QuestionItem[] = homeworkItems.map((it) => ({
        id: makeId('hwq'),
        type: 'مقالي قصير',
        prompt: it.prompt,
        options: [],
        correctAnswer: it.answer,
        points: 2,
        difficulty: 'medium',
        unit,
        lesson,
        skill: 'الفهم والتطبيق',
      }));
      const exam: Exam = {
        id: hwId,
        title: `واجب منزلي — ${title}`,
        examPurpose: 'homework',
        stage,
        grade,
        system: 'عام',
        subject,
        unit,
        lesson,
        totalMarks: hwQuestions.length * 2,
        durationMinutes: 15,
        questionCount: hwQuestions.length,
        questions: hwQuestions,
        published: false,
        createdAt: now,
      };
      await saveExamWithSealedAnswerKey(
        exam,
        hwQuestions.map((q) => ({
          id: q.id,
          type: q.type,
          correctAnswer: q.correctAnswer || '',
          points: q.points,
          prompt: q.prompt,
        }))
      );
      notify?.('success', 'تم حفظ الواجب المنزلي كمسودة مستقلة في قسم الامتحانات والواجبات!');
    } catch {
      notify?.('error', 'تعذر حفظ الواجب المنزلي الآن.');
    } finally {
      setSavingHw(false);
    }
  };

  const handleExportRemedial = async () => {
    const picked =
      selectedWeakKeys.length > 0
        ? selectedWeakKeys.map((i) => oralItems[i]).filter(Boolean)
        : oralItems.slice(0, 6);
    if (picked.length === 0) {
      notify?.('info', 'اختر نقطة واحدة على الأقل لتصدير المذكرة العلاجية.');
      return;
    }
    setExportingRemedial(true);
    try {
      await exportRemedialSheetPdf({
        title,
        subject,
        grade,
        teacherName,
        weakItems: picked.map((p) => ({ label: p.prompt, detail: p.answer })),
      });
      notify?.('success', `تم تنزيل المذكرة العلاجية المركّزة (${picked.length} نقطة) بصيغة PDF!`);
    } catch {
      notify?.('error', 'تعذر إنشاء المذكرة العلاجية.');
    } finally {
      setExportingRemedial(false);
    }
  };

  const handleAddTimelinePage = async () => {
    if (!blueprint) {
      notify?.('info', 'أنشئ مذكرة الإنفوجرافيك أولاً لإلحاق صفحة الخط الزمني بها.');
      return;
    }
    setAppendingTimeline(true);
    try {
      const page = buildTimelinePosterPage(timeline, comparisons, blueprint);
      await onAppendPosterPage(page);
      notify?.('success', 'تمت إضافة صفحة الخط الزمني والمقارنات داخل المذكرة بنجاح!');
    } catch {
      notify?.('error', 'تعذر حفظ صفحة الخط الزمني داخل المذكرة الآن.');
    } finally {
      setAppendingTimeline(false);
    }
  };

  const handleAppendDiffUpdates = async () => {
    if (!blueprint || !diffResult || diffResult.added.length === 0) return;
    setAppendingDiff(true);
    try {
      const nextNum = (blueprint.pages?.length || 0) + 1;
      const updatePage: PosterPage = {
        id: `page_diff_${Date.now()}`,
        pageNumber: nextNum,
        layoutType: 'infographic_split',
        ribbonTitle: blueprint.title,
        heroTitle: 'تحديثات ومعلومات جديدة مضافة للدرس',
        lessonBadge: `تحديث تلقائي (${diffResult.added.length} نقطة جديدة)`,
        lessonSubtitle: `${subject} • ${grade}`,
        gradeBadge: grade,
        termBadge: blueprint.term,
        subjectTag: subject,
        stampText: 'نسخة محدّثة ✓',
        sections: [
          {
            id: `sec_diff_${Date.now()}`,
            title: 'ما أُضيف حديثًا في النسخة المعدّلة',
            colorTheme: 'emerald',
            illustrationKey: 'books',
            layoutVariant: 'scene_bullets',
            bullets: diffResult.added.map((line) => ({ text: line, highlight: true })),
          },
        ],
        footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
        totalBookletPagesLabel: `${nextNum} صفحة`,
      };
      await onAppendPosterPage(updatePage, diffResult.added.join('\n'));
      setNewVersionText('');
      notify?.('success', `تمت إضافة ${diffResult.added.length} نقطة جديدة كصفحة تحديث داخل المذكرة!`);
    } catch {
      notify?.('error', 'تعذر حفظ صفحة التحديث داخل المذكرة الآن.');
    } finally {
      setAppendingDiff(false);
    }
  };

  const comparisonRowsCount = comparisons.reduce((acc, c) => acc + c.rows.length, 0);

  const tabs: Array<{ id: ChainTabId; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'prep', label: 'تحضير الحصة', icon: ClipboardList },
    { id: 'oral', label: 'شفوي وسط الحصة', icon: Mic },
    { id: 'homework', label: 'واجب منزلي', icon: Home },
    { id: 'remedial', label: 'مذكرة علاجية', icon: HeartPulse },
    { id: 'timeline', label: `خط زمني ومقارنات (${timeline.length + comparisonRowsCount})`, icon: CalendarClock },
    { id: 'diff', label: 'تحديث ذكي (مقارنة)', icon: GitCompare },
  ];

  const currentOral = oralItems[oralIdx];

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 no-print"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="font-display font-black text-sm sm:text-base text-[#FDE68A] truncate">
              سلسلة التدريس الذكية — {title}
            </h4>
            <p className="text-[11px] text-slate-300">
              من نفس النص الواحد: تحضير ← شفوي ← واجب ← علاج ← خط زمني ← تحديث ذكي
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Pills */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto text-xs">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold whitespace-nowrap transition ${
                  tab === t.id
                    ? 'bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C]'
                    : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {tab === 'prep' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h5 className="font-display font-black text-sm text-[#0A192F] dark:text-[#FDE68A]">
                  ورقة تحضير سريعة للمدرس ({prepPlan.durationMinutes} دقيقة)
                </h5>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafely(prepPlan.formattedMarkdown);
                    if (ok) notify?.('success', 'تم نسخ ورقة التحضير بنجاح!');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 font-black"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ ورقة التحضير</span>
                </button>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <p className="font-black text-slate-800 dark:text-slate-100">أهداف الدرس:</p>
                {prepPlan.objectives.map((obj, idx) => (
                  <p key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{obj}</span>
                  </p>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {prepPlan.timeSlots.map((slot, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#C89B3C]/45 bg-amber-50/40 dark:bg-amber-950/20 p-3"
                  >
                    <div className="flex items-center justify-between font-black text-[#0A192F] dark:text-[#FDE68A]">
                      <span>{slot.phase}</span>
                      <span className="tabular-nums">{slot.minutes} د</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-1">{slot.focus}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <p className="font-black text-slate-800 dark:text-slate-100">أسئلة افتتاحية لجذب انتباه الطلاب:</p>
                {prepPlan.openingQuestions.map((q, i) => (
                  <p key={i} className="text-slate-700 dark:text-slate-300">
                    {i + 1}. {q}
                  </p>
                ))}
              </div>
            </div>
          )}

          {tab === 'oral' && (
            <div className="space-y-4">
              {oralItems.length === 0 ? (
                <p className="text-center text-slate-500 py-8 font-bold">
                  لا توجد أسئلة كافية بعد. فعّل الملحق المقالي أو الامتحان لتظهر الأسئلة الشفوية هنا.
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between font-bold text-slate-600 dark:text-slate-300">
                    <span>وضع العرض على البروجكتور / السبورة الذكية</span>
                    <span className="tabular-nums">
                      سؤال {oralIdx + 1} من {oralItems.length}
                    </span>
                  </div>
                  <div className="rounded-2xl border-2 border-[#C89B3C] bg-[#0A192F] text-white p-6 text-center space-y-4">
                    <span className="inline-block rounded-full bg-[#D4AF37] text-[#0A192F] px-3 py-1 text-[11px] font-black">
                      {currentOral?.category}
                    </span>
                    <p className="text-lg sm:text-xl font-display font-black leading-relaxed">
                      {currentOral?.prompt}
                    </p>
                    {oralShowAns ? (
                      <div className="rounded-xl bg-emerald-950/70 border border-emerald-400/50 p-3.5 text-emerald-100 text-sm font-bold leading-relaxed">
                        {currentOral?.answer}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOralShowAns(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/30 px-4 py-2 font-black hover:bg-white/25"
                      >
                        <Eye className="w-4 h-4" />
                        <span>إظهار الإجابة النموذجية</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={oralIdx <= 0}
                      onClick={() => {
                        setOralIdx((i) => Math.max(0, i - 1));
                        setOralShowAns(false);
                      }}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2 font-bold disabled:opacity-40"
                    >
                      السؤال السابق
                    </button>
                    <button
                      type="button"
                      disabled={oralIdx >= oralItems.length - 1}
                      onClick={() => {
                        setOralIdx((i) => Math.min(oralItems.length - 1, i + 1));
                        setOralShowAns(false);
                      }}
                      className="rounded-xl bg-[#D4AF37] text-[#0A192F] px-5 py-2 font-black disabled:opacity-40"
                    >
                      السؤال التالي
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'homework' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-display font-black text-sm text-[#0A192F] dark:text-[#FDE68A]">
                  واجب منزلي قصير مستقل ({homeworkItems.length} أسئلة)
                </h5>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(homeworkWhatsappText);
                      if (ok) notify?.('success', 'تم نسخ الواجب لإرساله واتساب!');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-3.5 py-2 font-black"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>نسخ الواجب واتساب</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingHw}
                    onClick={() => void handleSaveHomeworkDraft()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 font-black disabled:opacity-50"
                  >
                    {savingHw ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Home className="w-3.5 h-3.5" />}
                    <span>حفظ كواجب بالمنصة</span>
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {homeworkItems.map((it, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {it.prompt}
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      نموذج الإجابة: {it.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'remedial' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="font-display font-black text-sm text-[#0A192F] dark:text-[#FDE68A]">
                    مذكرة علاجية مركّزة للنقاط الصعبة
                  </h5>
                  <p className="text-[11px] text-slate-500">
                    علّم على النقاط التي أخطأ فيها أغلب الطلاب، أو اتركها فارغة لتصدير أول ٦ نقاط أساسية تلقائيًا.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exportingRemedial || oralItems.length === 0}
                  onClick={() => void handleExportRemedial()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 text-white px-4 py-2 font-black hover:bg-amber-700 disabled:opacity-50"
                >
                  {exportingRemedial ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                  <span>تصدير PDF المذكرة العلاجية ({selectedWeakKeys.length || Math.min(6, oralItems.length)})</span>
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {oralItems.map((it, idx) => (
                  <label
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 cursor-pointer hover:bg-amber-50/40 dark:hover:bg-amber-950/20"
                  >
                    <input
                      type="checkbox"
                      checked={selectedWeakKeys.includes(idx)}
                      onChange={() => toggleWeak(idx)}
                      className="mt-1 rounded text-amber-600"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100">{it.prompt}</p>
                      <p className="text-[11px] text-slate-500 truncate">{it.answer}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {tab === 'timeline' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-display font-black text-sm text-[#0A192F] dark:text-[#FDE68A]">
                  الخط الزمني والمقارنات المستخرجة تلقائيًا
                </h5>
                {blueprint && (timeline.length > 0 || comparisons.length > 0) && (
                  <button
                    type="button"
                    disabled={appendingTimeline}
                    onClick={() => void handleAddTimelinePage()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2 font-black disabled:opacity-50"
                  >
                    {appendingTimeline ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>إلحاقها كصفحة داخل المذكرة</span>
                  </button>
                )}
              </div>
              {timeline.length === 0 && comparisons.length === 0 ? (
                <p className="text-center text-slate-500 py-8 font-bold">
                  لم يُكتشف تواريخ زمنية أو جمل مقارنة صريحة في هذا النص.
                </p>
              ) : (
                <>
                  {timeline.length > 0 && (
                    <div className="space-y-2 border-r-2 border-[#C89B3C] pr-4">
                      {timeline.map((t, idx) => (
                        <div key={idx} className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-3">
                          <span className="inline-block rounded-full bg-[#0A192F] text-[#FDE68A] px-2.5 py-0.5 text-[11px] font-black tabular-nums mb-1">
                            {t.year}
                          </span>
                          <p className="font-bold text-slate-800 dark:text-slate-100">{t.event}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {comparisons.map((comp, cIdx) => (
                    <div key={cIdx} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="bg-[#0A192F] text-[#FDE68A] px-3.5 py-2 font-black">{comp.title}</div>
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {comp.rows.map((r, rIdx) => (
                          <div key={rIdx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-2.5">
                            <span className="font-black text-[#0A192F] dark:text-[#FDE68A]">{r.aspect}</span>
                            <span className="sm:col-span-3 text-slate-700 dark:text-slate-300">{r.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {tab === 'diff' && (
            <div className="space-y-3">
              <p className="font-bold text-slate-700 dark:text-slate-300">
                الصق النسخة المحدّثة من نفس الدرس لتكتشف فورًا ما أُضيف أو تغيّر، وتُحدّث المذكرة بالجديد فقط دون إعادة التصميم:
              </p>
              <textarea
                rows={5}
                value={newVersionText}
                onChange={(e) => setNewVersionText(e.target.value)}
                placeholder="الصق النسخة الجديدة أو التعديل الوزاري هنا..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 leading-relaxed"
              />
              {diffResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 font-black tabular-nums">
                    <span className="rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 px-3 py-1">
                      معلومات جديدة: {diffResult.added.length}
                    </span>
                    <span className="rounded-full bg-rose-100 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200 px-3 py-1">
                      نقاط حُذفت أو تغيّرت: {diffResult.removed.length}
                    </span>
                    <span className="rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 px-3 py-1">
                      نقاط ثابتة كما هي: {diffResult.unchangedCount}
                    </span>
                  </div>

                  {diffResult.added.length > 0 && (
                    <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-emerald-900 dark:text-emerald-200">المعلومات الجديدة المكتشفة:</strong>
                        {blueprint && (
                          <button
                            type="button"
                            disabled={appendingDiff}
                            onClick={() => void handleAppendDiffUpdates()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-3 py-1.5 font-black disabled:opacity-50"
                          >
                            {appendingDiff ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                            <span>أضف الجديد فقط كصفحة تحديث في المذكرة</span>
                          </button>
                        )}
                      </div>
                      <ul className="space-y-1 text-emerald-950 dark:text-emerald-100">
                        {diffResult.added.map((line, i) => (
                          <li key={i}>+ {line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {diffResult.removed.length > 0 && (
                    <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/20 p-3 space-y-1">
                      <strong className="text-rose-900 dark:text-rose-200 block">نقاط تغيّرت أو لم تعد في النسخة الجديدة:</strong>
                      <ul className="space-y-1 text-rose-900 dark:text-rose-100 text-[11px]">
                        {diffResult.removed.slice(0, 15).map((line, i) => (
                          <li key={i}>− {line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
