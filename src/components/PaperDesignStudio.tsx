import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  FileDown,
  Image as ImageIcon,
  LayoutTemplate,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import {
  DEFAULT_PAPER_DESIGN,
  type Exam,
  type ExamAnswerKey,
  type PaperDesignConfig,
  type PlatformSettings,
} from '../types';
import { saveSettings } from '../services/platformService';
import { BrandEmblem } from './TeacherBrand';

interface PaperDesignStudioProps {
  exam: Exam;
  answers?: ExamAnswerKey['answers'];
  initialDesign?: PaperDesignConfig;
  settings?: PlatformSettings;
  onSaveDesignToExam?: (design: PaperDesignConfig) => Promise<void>;
  onExportWord: (exam: Exam, includeAnswers: boolean, design: PaperDesignConfig) => Promise<void>;
  onClose?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const PaperDesignStudio: React.FC<PaperDesignStudioProps> = ({
  exam,
  answers = [],
  initialDesign,
  settings,
  onSaveDesignToExam,
  onExportWord,
  onClose,
  notify,
}) => {
  const [design, setDesign] = useState<PaperDesignConfig>(
    initialDesign || exam.paperDesign || settings?.defaultPaperDesign || DEFAULT_PAPER_DESIGN
  );
  const [mode, setMode] = useState<'questions' | 'answers'>('questions');
  const [savingDefault, setSavingDefault] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const paperRef = useRef<HTMLDivElement | null>(null);

  const answerMap = useMemo(() => new Map(answers.map((a) => [a.id, a])), [answers]);

  // Estimate A4 page count cleanly from question height weight
  const estimatedPages = useMemo(() => {
    const lineWeight = exam.questions.reduce((acc, q) => {
      const optRows = q.options && q.options.length > 0 ? (design.twoColumns ? 2 : q.options.length) : 2;
      return acc + 2 + optRows;
    }, 6);
    const linesPerPage = design.twoColumns ? 48 : Math.round(38 * (13 / Math.max(11, design.fontSize)));
    return Math.max(1, Math.ceil(lineWeight / Math.max(20, linesPerPage)));
  }, [exam.questions, design]);

  const handleSaveDefaultLayout = async () => {
    setSavingDefault(true);
    try {
      if (settings) {
        await saveSettings({ ...settings, defaultPaperDesign: design });
      }
      if (onSaveDesignToExam) {
        await onSaveDesignToExam(design);
      }
      notify('success', 'تم حفظ تصميم الورقة كتنسيق افتراضي مفضل للامتحانات.');
    } finally {
      setSavingDefault(false);
    }
  };

  const handleExportPng = async () => {
    if (!paperRef.current) return;
    setExportingPng(true);
    try {
      const dataUrl = await toPng(paperRef.current, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: true,
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${exam.title}-${mode === 'answers' ? 'نموذج-الإجابة' : 'الورقة'}.png`;
      a.click();
      notify('success', 'تم تصدير ورقة الامتحان كصورة PNG عالية الجودة.');
    } catch {
      notify('error', 'تعذر تصدير الصورة PNG. يمكنك استخدام الطباعة أو تصدير Word.');
    } finally {
      setExportingPng(false);
    }
  };

  const applyPreset = (style: PaperDesignConfig['templateStyle']) => {
    if (style === 'classic') {
      setDesign({
        ...design,
        templateStyle: 'classic',
        twoColumns: false,
        showBubbleGrid: false,
        fontSize: 13,
        questionSpacing: 14,
        marginMm: 14,
      });
    } else if (style === 'compact') {
      setDesign({
        ...design,
        templateStyle: 'compact',
        twoColumns: true,
        showBubbleGrid: false,
        fontSize: 12,
        questionSpacing: 10,
        marginMm: 10,
      });
    } else if (style === 'bubble_sheet') {
      setDesign({
        ...design,
        templateStyle: 'bubble_sheet',
        twoColumns: false,
        showBubbleGrid: true,
        fontSize: 13,
        questionSpacing: 12,
        marginMm: 12,
      });
    } else if (style === 'luxury_navy_gold') {
      setDesign({
        ...design,
        templateStyle: 'luxury_navy_gold',
        twoColumns: false,
        showBubbleGrid: false,
        showStudentBox: true,
        fontSize: 14,
        questionSpacing: 16,
        marginMm: 14,
      });
    } else if (style === 'final_revision') {
      setDesign({
        ...design,
        templateStyle: 'final_revision',
        twoColumns: true,
        showBubbleGrid: false,
        showStudentBox: false,
        fontSize: 12,
        questionSpacing: 10,
        marginMm: 11,
      });
    } else {
      setDesign({
        ...design,
        templateStyle: 'oral_exam',
        twoColumns: false,
        showBubbleGrid: false,
        showStudentBox: true,
        fontSize: 15,
        questionSpacing: 18,
        marginMm: 15,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Controls Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="w-5 h-5 text-[#C89B3C]" />
            <div>
              <h3 className="text-base font-display font-bold">
                استوديو تصميم ورقة الامتحان A4
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                الصفحات التقديرية: {estimatedPages} صفحة A4 · منع قص الأسئلة تلقائياً
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode('questions')}
                className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap ${
                  mode === 'questions' ? 'bg-[#0A192F] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ورقة الأسئلة
              </button>
              <button
                type="button"
                onClick={() => setMode('answers')}
                className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap ${
                  mode === 'answers' ? 'bg-[#0A192F] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                نموذج الإجابة
              </button>
            </div>

            <button
              type="button"
              disabled={savingDefault}
              onClick={handleSaveDefaultLayout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <BookmarkCheck className="w-4 h-4 text-[#C89B3C]" />
              <span>{savingDefault ? 'جاري الحفظ...' : 'حفظ التصميم المفضل'}</span>
            </button>

            <button
              type="button"
              onClick={() => onExportWord(exam, mode === 'answers', design)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              <span>تصدير Word</span>
            </button>

            <button
              type="button"
              disabled={exportingPng}
              onClick={handleExportPng}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] px-3.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-60"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{exportingPng ? 'جاري التصدير...' : 'تصدير PNG'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#D4AF37]" />
              <span>طباعة / PDF</span>
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                رجوع
              </button>
            )}
          </div>
        </div>

        {/* Presets & Layout Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end text-xs">
          <div className="lg:col-span-2">
            <label className="block font-semibold mb-1.5">قالب الورقة</label>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'classic' as const, label: 'رسمي مدرسي' },
                { id: 'luxury_navy_gold' as const, label: 'كحلي وذهبي' },
                { id: 'compact' as const, label: 'اقتصادي عمودين' },
                { id: 'final_revision' as const, label: 'مراجعة نهائية' },
                { id: 'oral_exam' as const, label: 'امتحان شفوي' },
                { id: 'bubble_sheet' as const, label: 'بابل شيت' },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyPreset(tpl.id)}
                  className={`px-2 py-1.5 rounded-lg font-semibold border transition-colors whitespace-nowrap ${
                    design.templateStyle === tpl.id
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1 tabular-nums">
              حجم الخط ({design.fontSize}px)
            </label>
            <input
              type="range"
              min={11}
              max={18}
              value={design.fontSize}
              onChange={(e) => setDesign({ ...design, fontSize: Number(e.target.value) })}
              className="w-full accent-[#C89B3C]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 tabular-nums">
              تباعد الأسئلة ({design.questionSpacing}px)
            </label>
            <input
              type="range"
              min={8}
              max={24}
              value={design.questionSpacing}
              onChange={(e) => setDesign({ ...design, questionSpacing: Number(e.target.value) })}
              className="w-full accent-[#C89B3C]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 tabular-nums">
              الهوامش ({design.marginMm}mm)
            </label>
            <input
              type="range"
              min={8}
              max={22}
              value={design.marginMm}
              onChange={(e) => setDesign({ ...design, marginMm: Number(e.target.value) })}
              className="w-full accent-[#C89B3C]"
            />
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setDesign(DEFAULT_PAPER_DESIGN)}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-2 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={design.logoFirstPageOnly}
              onChange={(e) => setDesign({ ...design, logoFirstPageOnly: e.target.checked })}
            />
            <span>شعار المعلم والترويسة في الصفحة الأولى فقط</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={design.showStudentBox}
              onChange={(e) => setDesign({ ...design, showStudentBox: e.target.checked })}
            />
            <span>صندوق بيانات الطالب</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={design.twoColumns}
              onChange={(e) => setDesign({ ...design, twoColumns: e.target.checked })}
            />
            <span>تنسيق عمودين (للمراجعة والتوفير)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={design.showBubbleGrid}
              onChange={(e) => setDesign({ ...design, showBubbleGrid: e.target.checked })}
            />
            <span>إرفاق جدول تظليل (Bubble Sheet)</span>
          </label>
          <input
            type="text"
            value={design.customHeaderNote || ''}
            onChange={(e) => setDesign({ ...design, customHeaderNote: e.target.value })}
            placeholder="ملحوظة إضافية في الترويسة (اختياري)..."
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Live A4 Paper Sheet Preview & Print Area */}
      <div
        ref={paperRef}
        className={`bg-white text-slate-900 rounded-2xl shadow-sm max-w-[210mm] mx-auto print:border-none print:shadow-none ${
          design.templateStyle === 'luxury_navy_gold'
            ? 'border-4 border-double border-[#C89B3C]'
            : 'border border-slate-300'
        }`}
        style={{
          padding: `${design.marginMm}mm`,
          fontSize: `${design.fontSize}px`,
        }}
      >
        {/* First-Page Official Masthead */}
        <header
          className={`pb-4 mb-5 flex items-center justify-between gap-4 ${
            design.templateStyle === 'luxury_navy_gold'
              ? 'border-b-4 border-[#C89B3C] bg-[#0A192F] text-white p-4 rounded-xl'
              : 'border-b-2 border-[#0A192F]'
          }`}
        >
          <div className="flex items-center gap-3">
            <BrandEmblem size="md" />
            <div>
              <h1
                className={`text-xl font-display font-extrabold ${
                  design.templateStyle === 'luxury_navy_gold' ? 'text-[#D4AF37]' : 'text-[#0A192F]'
                }`}
              >
                {settings?.teacherName || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜'}
              </h1>
              <p
                className={`text-xs font-semibold ${
                  design.templateStyle === 'luxury_navy_gold' ? 'text-slate-200' : 'text-[#8A661B]'
                }`}
              >
                {design.customHeaderNote ? `${design.customHeaderNote} · ` : ''}
                {design.templateStyle === 'final_revision' ? 'ورقة مراجعة نهائية · ' : ''}
                {design.templateStyle === 'oral_exam' ? 'تقييم شفوي · ' : ''}
                تواصل: {settings?.phones?.filter(Boolean).join(' · ') || '01069128848 · 01120296310'}
              </p>
            </div>
          </div>
          <div className="text-left text-xs space-y-0.5">
            <p className="font-bold text-sm text-[#0A192F]">
              {exam.title} {exam.variantLabel ? `(نموذج ${exam.variantLabel})` : ''}{' '}
              {mode === 'answers' ? '— نموذج الإجابة' : ''}
            </p>
            <p>
              المادة: {exam.subject} · الصف: {exam.grade}
            </p>
            <p className="tabular-nums">
              الزمن: {exam.durationMinutes} دقيقة · الدرجة الكلية: {exam.totalMarks}
            </p>
          </div>
        </header>

        {mode === 'questions' && design.showStudentBox && (
          <div className="mb-4 p-3 rounded-lg border border-slate-300 text-xs grid grid-cols-3 gap-4">
            <div>اسم الطالب: ..................................</div>
            <div>المجموعة: ..........................</div>
            <div className="tabular-nums">الدرجة: ....... / {exam.totalMarks}</div>
          </div>
        )}

        {exam.instructions && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <strong>تعليمات:</strong> {exam.instructions}
          </div>
        )}

        {/* Questions Canvas */}
        <div
          className={design.twoColumns ? 'grid grid-cols-1 md:grid-cols-2 gap-x-6' : ''}
          style={{ rowGap: `${design.questionSpacing}px`, display: design.twoColumns ? 'grid' : 'flex', flexDirection: 'column', gap: `${design.questionSpacing}px` }}
        >
          {exam.questions.map((q, idx) => {
            const ansItem = answerMap.get(q.id);
            const fallbackAns = (q as unknown as { correctAnswer?: string }).correctAnswer;
            const resolvedAns = ansItem?.correctAnswer || fallbackAns || '—';
            const resolvedExp = ansItem?.explanation || (q as unknown as { explanation?: string }).explanation;

            return (
              <div
                key={q.id}
                className="exam-question-block border-b border-slate-200 pb-2.5"
              >
                <p className="font-bold text-slate-900 leading-relaxed">
                  س{idx + 1} ({q.points} د) [{q.type}]: {q.prompt}
                </p>
                {q.options && q.options.length > 0 && (
                  <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 pr-3 text-[0.92em]">
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx}>
                        {['أ', 'ب', 'ج', 'د', 'هـ'][oIdx] || oIdx + 1}) {opt}
                      </div>
                    ))}
                  </div>
                )}
                {mode === 'questions' && (!q.options || q.options.length === 0) && (
                  <div className="mt-2 h-8 border-b border-dashed border-slate-300" />
                )}
                {mode === 'answers' && (
                  <div className="mt-1.5 pr-3 text-[0.9em] text-emerald-800 font-bold">
                    الإجابة النموذجية: {resolvedAns}
                    {resolvedExp && (
                      <span className="block font-normal text-slate-600 mt-0.5">
                        التوضيح: {resolvedExp}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Optional Bubble Sheet Grid */}
        {mode === 'questions' && design.showBubbleGrid && (
          <div className="mt-6 pt-4 border-t-2 border-[#0A192F] exam-question-block">
            <h4 className="text-sm font-bold text-[#0A192F] mb-2">
              بطاقة تظليل الإجابات (Bubble Sheet)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {exam.questions
                .map((q, idx) => ({ q, num: idx + 1 }))
                .filter((x) => x.q.options && x.q.options.length > 0)
                .map((item) => (
                  <div
                    key={item.q.id}
                    className="flex items-center justify-between border border-slate-300 rounded px-2 py-1"
                  >
                    <span className="font-bold tabular-nums">س{item.num}</span>
                    <div className="flex items-center gap-1.5">
                      {['أ', 'ب', 'ج', 'د'].slice(0, Math.max(2, item.q.options.length)).map((l) => (
                        <span
                          key={l}
                          className="w-5 h-5 rounded-full border border-slate-500 flex items-center justify-center text-[10px]"
                        >
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
