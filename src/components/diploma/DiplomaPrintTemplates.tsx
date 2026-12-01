import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type {
  DiplomaExam,
  DiplomaMcqQuestion,
  DiplomaMistake,
  DiplomaSource,
} from '../../types';
import { QrCodeSvg } from '../QrCodeSvg';
import { getShareableAppOrigin } from '../../lib/clipboard';

export type DiplomaPrintPayload =
  | {
      kind: 'blank_bubble';
      title: string;
      departmentName?: string;
      courseName: string;
      questionCount: number;
      durationMinutes: number;
      questionStyle?: 'mcq4' | 'true_false' | 'mixed';
      questions?: DiplomaMcqQuestion[];
    }
  | {
      kind: 'exam_paper';
      exam: DiplomaExam;
      includeAnswers: boolean;
    }
  | {
      kind: 'cram_sheet';
      departmentName: string;
      sources: DiplomaSource[];
      mistakes: DiplomaMistake[];
      studentName: string;
    }
  | {
      kind: 'certificate';
      certCode?: string;
      studentName: string;
      departmentName: string;
      examTitle: string;
      scorePct: number;
      correctCount: number;
      totalQuestions: number;
      issuedDate: string;
    }
  | {
      kind: 'exam_variants';
      exam: DiplomaExam;
    }
  | {
      kind: 'top_student_certificate';
      certCode?: string;
      studentName: string;
      departmentName: string;
      rank: number;
      points: number;
      avgScorePct?: number;
      badgeTitle?: string;
      periodLabel?: string;
      issuedDate: string;
    };

interface DiplomaPrintTemplatesProps {
  payload: DiplomaPrintPayload | null;
  onClose: () => void;
}

const BUBBLE_AR = ['أ', 'ب', 'ج', 'د'];

function deterministicShuffle<T>(arr: T[], seedOffset: number): T[] {
  const copy = [...arr];
  let seed = (seedOffset + 17) * 9301 + 49297;
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export const DiplomaPrintTemplates: React.FC<DiplomaPrintTemplatesProps> = ({
  payload,
  onClose,
}) => {
  useEffect(() => {
    if (!payload) return;
    document.body.setAttribute('data-assistant-printing', 'true');
    return () => {
      document.body.removeAttribute('data-assistant-printing');
    };
  }, [payload]);

  if (!payload || typeof document === 'undefined') return null;

  const renderContent = () => {
    if (payload.kind === 'blank_bubble') {
      const count = Math.min(100, Math.max(5, payload.questionCount || 20));
      const rows = Array.from({ length: count }, (_, idx) => {
        const q = payload.questions?.[idx];
        const isTf =
          q?.options?.length === 2 || payload.questionStyle === 'true_false';
        return { num: idx + 1, isTf };
      });
      const half = Math.ceil(rows.length / 2);
      const colA = rows.slice(0, half);
      const colB = rows.slice(half);

      return (
        <div className="space-y-4">
          <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-slate-600">
                أكاديمية الدبلومة التربوية — ورقة إجابة بابل شيت رسمية
              </p>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">{payload.title}</h1>
              <p className="text-xs text-slate-700 mt-0.5">
                {payload.departmentName ? `${payload.departmentName} · ` : ''}
                المقرر: {payload.courseName} · عدد الأسئلة: {count} · الزمن: {payload.durationMinutes} دقيقة
              </p>
            </div>
            <div className="border border-slate-400 rounded-lg px-3 py-2 text-xs space-y-1 min-w-[190px]">
              <p>الاسم: .......................................</p>
              <p>رقم الجلوس / الكود: ......................</p>
              <p>التاريخ: ........ / ........ / 202...</p>
            </div>
          </div>

          <div className="bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-[11px] text-slate-800">
            تعليمات التظليل: ظلّل الدائرة كاملة بالقلم الجاف أو الرصاص (لا تضع علامة صح أو خطأ داخل الدائرة ولا تظلّل أكثر من دائرة للسؤال الواحد).
          </div>

          <div className="grid grid-cols-2 gap-6">
            {[colA, colB].map((col, cIdx) => (
              <table key={cIdx} className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="border border-slate-700 py-1.5 px-2 text-center w-12">س</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-center" colSpan={4}>
                      تظليل الإجابة الصحيحة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {col.map((r) => (
                    <tr key={r.num} className="even:bg-slate-50">
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-bold tabular-nums">
                        {r.num}
                      </td>
                      {(r.isTf ? ['صح', 'خطأ'] : BUBBLE_AR).map((ltr) => (
                        <td
                          key={ltr}
                          className="border border-slate-300 py-1.5 px-1 text-center"
                        >
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border-2 border-slate-700 text-[10px] font-bold">
                            {ltr}
                          </span>
                        </td>
                      ))}
                      {r.isTf && (
                        <>
                          <td className="border border-slate-300" />
                          <td className="border border-slate-300" />
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </div>
      );
    }

    if (payload.kind === 'exam_paper') {
      const { exam, includeAnswers } = payload;
      return (
        <div className="space-y-4">
          <div className="border-b-2 border-slate-900 pb-3 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-slate-600">
                أكاديمية الدبلومة التربوية — {includeAnswers ? 'نموذج الإجابة والتعليل' : 'كراسة أسئلة البابل شيت'}
              </p>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">{exam.title}</h1>
              <p className="text-xs text-slate-700 mt-0.5">
                {exam.departmentName ? `${exam.departmentName} · ` : ''}
                {exam.courseName} · {exam.questions.length} سؤال · {exam.durationMinutes} دقيقة
                {exam.examYear ? ` · دفعة ${exam.examYear}` : ''}
                {exam.examTerm ? ` (${exam.examTerm})` : ''}
              </p>
            </div>
            <div className="border border-slate-400 rounded-lg px-3 py-1.5 text-xs">
              <p>الطالب: ..............................</p>
              <p>الدرجة: .......... / {exam.questions.length}</p>
            </div>
          </div>

          <div className="space-y-3">
            {exam.questions.map((q, idx) => {
              const opts = q.options.slice(0, 4);
              const letters = opts.length === 2 ? ['صح', 'خطأ'] : BUBBLE_AR;
              return (
                <div
                  key={q.id}
                  className="border-b border-slate-200 pb-2.5 break-inside-avoid space-y-1.5"
                >
                  <p className="text-sm font-bold text-slate-900">
                    س{idx + 1}: {q.prompt}
                  </p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs pr-2">
                    {opts.map((opt, oIdx) => {
                      const isCorrect = includeAnswers && q.correctIndex === oIdx;
                      return (
                        <div
                          key={oIdx}
                          className={`flex items-center gap-1.5 ${
                            isCorrect ? 'font-bold text-emerald-800 underline' : 'text-slate-800'
                          }`}
                        >
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-slate-700 text-[10px] font-bold shrink-0">
                            {letters[oIdx] || oIdx + 1}
                          </span>
                          <span>{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                  {includeAnswers && (q.focusTip || q.explanation) && (
                    <p className="text-[11px] text-slate-700 bg-slate-100 rounded px-2 py-1">
                      <strong>المعلومة المؤكدة:</strong> {q.focusTip || q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (payload.kind === 'cram_sheet') {
      const pinnedPoints = payload.sources.flatMap((s) =>
        (s.focusPoints || [])
          .filter((fp) => fp.pinned || fp.importance === 'critical')
          .map((fp) => ({ ...fp, courseName: s.courseName, bookName: s.bookName }))
      );
      const comparisons = payload.sources.flatMap((s) => s.comparisons || []);
      const activeMistakes = payload.mistakes.filter((m) => m.status === 'active_reminder');

      return (
        <div className="space-y-4">
          <div className="border-b-2 border-slate-900 pb-3">
            <p className="text-xs font-bold text-slate-600">
              أكاديمية الدبلومة التربوية — ورقة المراجعة المكثفة ليلة الامتحان
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">
              ملخص ليلة الامتحان — {payload.departmentName}
            </h1>
            <p className="text-xs text-slate-700">
              إعداد للطالب: {payload.studentName} · المصادر: {payload.sources.length} · النقط المثبتة والحرجة: {pinnedPoints.length}
            </p>
          </div>

          {pinnedPoints.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold bg-slate-900 text-white px-3 py-1 rounded">
                أولاً: أهم النقط والفخاخ موضع الامتحان ({pinnedPoints.length})
              </h2>
              <div className="space-y-2">
                {pinnedPoints.slice(0, 30).map((fp, i) => (
                  <div key={`${fp.id}_${i}`} className="border border-slate-300 rounded p-2 text-xs break-inside-avoid">
                    <p className="font-bold text-slate-900">
                      {i + 1}. {fp.title}{' '}
                      <span className="font-normal text-slate-500">({fp.courseName})</span>
                    </p>
                    <p className="text-slate-700 mt-0.5">{fp.detail}</p>
                    {fp.examTrap && (
                      <p className="text-[11px] font-semibold text-amber-900 mt-0.5">
                        فخ الامتحان: {fp.examTrap}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {comparisons.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold bg-slate-900 text-white px-3 py-1 rounded">
                ثانياً: جدول الفروق والمقارنات الحاسمة
              </h2>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-200">
                    <th className="border border-slate-400 p-1.5 text-right w-1/3">المفهومان</th>
                    <th className="border border-slate-400 p-1.5 text-right">الفرق الجوهري</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.slice(0, 20).map((c, i) => (
                    <tr key={i}>
                      <td className="border border-slate-300 p-1.5 font-bold">
                        {c.conceptA} × {c.conceptB}
                      </td>
                      <td className="border border-slate-300 p-1.5">{c.difference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeMistakes.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold bg-red-900 text-white px-3 py-1 rounded">
                ثالثاً: أسئلة أخطأت فيها سابقاً — انتبه لها قبل اللجنة ({activeMistakes.length})
              </h2>
              <div className="space-y-1.5">
                {activeMistakes.slice(0, 15).map((m, i) => (
                  <div key={m.id} className="border border-red-300 rounded p-2 text-xs break-inside-avoid">
                    <p className="font-bold">
                      {i + 1}. {m.prompt}
                    </p>
                    <p className="text-emerald-800 font-semibold mt-0.5">
                      الصواب: {m.correctAnswer} — {m.focusTip}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (payload.kind === 'exam_variants') {
      const { exam } = payload;
      const modelDefs = [
        { label: 'نموذج (أ)', seed: 11 },
        { label: 'نموذج (ب)', seed: 53 },
        { label: 'نموذج (ج)', seed: 97 },
      ];
      return (
        <div className="space-y-8">
          {modelDefs.map((model, mIdx) => {
            const orderedQuestions = deterministicShuffle(exam.questions, model.seed + mIdx * 7).map(
              (q, qIdx) => {
                const rawOpts = (q.options || []).slice(0, 4);
                if (rawOpts.length <= 2) {
                  return {
                    ...q,
                    shuffledOptions: rawOpts,
                    shuffledCorrectIndex: q.correctIndex,
                  };
                }
                const tagged = rawOpts.map((text, idx) => ({
                  text,
                  isCorrect: idx === q.correctIndex,
                }));
                const mixed = deterministicShuffle(tagged, model.seed + qIdx * 13);
                return {
                  ...q,
                  shuffledOptions: mixed.map((x) => x.text),
                  shuffledCorrectIndex: mixed.findIndex((x) => x.isCorrect),
                };
              }
            );

            return (
              <div
                key={model.label}
                className="space-y-4 pb-6 border-b-4 border-dashed border-slate-400 break-after-page"
              >
                <div className="border-b-2 border-slate-900 pb-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-slate-600">
                      أكاديمية الدبلومة التربوية — {model.label} (نسخة مرقمة ومخلطة لمنع الغش)
                    </p>
                    <h1 className="text-xl font-bold text-slate-900 mt-0.5">{exam.title}</h1>
                    <p className="text-xs text-slate-700 mt-0.5">
                      {exam.departmentName ? `${exam.departmentName} · ` : ''}
                      {exam.courseName} · {orderedQuestions.length} سؤال · {exam.durationMinutes} دقيقة
                    </p>
                  </div>
                  <div className="border-2 border-slate-900 rounded-lg px-3 py-1.5 text-xs font-bold text-center">
                    <p>{model.label}</p>
                    <p className="font-normal mt-0.5">الاسم: ........................</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {orderedQuestions.map((q, idx) => {
                    const opts = q.shuffledOptions;
                    const letters = opts.length === 2 ? ['صح', 'خطأ'] : BUBBLE_AR;
                    return (
                      <div key={`${model.label}_${q.id}_${idx}`} className="border-b border-slate-200 pb-2 break-inside-avoid space-y-1">
                        <p className="text-xs font-bold text-slate-900">
                          س{idx + 1}: {q.prompt}
                        </p>
                        {opts.length > 0 && (
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs pr-2">
                            {opts.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-1.5 text-slate-800">
                                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-slate-700 text-[9px] font-bold shrink-0">
                                  {letters[oIdx] || oIdx + 1}
                                </span>
                                <span>{opt}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Compact Answer Key Footer for this Variant */}
                <div className="rounded-lg border border-slate-400 bg-slate-50 p-3 text-[11px] break-inside-avoid">
                  <p className="font-bold text-slate-900 mb-1.5">
                    مفتاح تصحيح {model.label} (يُفصل للمصحح فقط):
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                    {orderedQuestions.map((q, idx) => {
                      const opts = q.shuffledOptions;
                      const letters = opts.length === 2 ? ['صح', 'خطأ'] : BUBBLE_AR;
                      const ansLabel =
                        q.shuffledCorrectIndex >= 0 && letters[q.shuffledCorrectIndex]
                          ? letters[q.shuffledCorrectIndex]
                          : q.correctAnswer || '—';
                      return (
                        <span key={idx} className="font-semibold">
                          س{idx + 1}: <strong>{ansLabel}</strong>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (payload.kind === 'top_student_certificate') {
      const rankLabel =
        payload.rank === 1
          ? 'المركز الأول على مستوى القسم'
          : payload.rank === 2
          ? 'المركز الثاني على مستوى القسم'
          : payload.rank === 3
          ? 'المركز الثالث على مستوى القسم'
          : `المركز رقم #${payload.rank}`;
      return (
        <div className="border-8 border-double border-[#C89B3C] p-8 text-center space-y-6 bg-white">
          <div className="space-y-2">
            <p className="text-sm font-bold text-[#9A721C]">
              منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 · منظومة الدبلومة التربوية
            </p>
            <h1 className="text-3xl font-bold text-[#0A192F]">شهادة شرف وتكريم الأوائل</h1>
          </div>

          <p className="text-base text-slate-700 leading-relaxed max-w-xl mx-auto">
            تمنح إدارة المنصة والقسم التربوي هذه الشهادة التقديرية إلى المتفوق/ة:
          </p>

          <div className="py-2.5 border-y-2 border-[#C89B3C]/60 max-w-md mx-auto">
            <p className="text-2xl font-bold text-[#0A192F]">{payload.studentName}</p>
          </div>

          <div className="space-y-1.5 text-sm text-slate-800">
            <p className="text-lg font-bold text-[#9A721C]">{rankLabel}</p>
            <p>
              القسم والتخصص: <strong>{payload.departmentName}</strong>
              {payload.periodLabel ? ` · (${payload.periodLabel})` : ''}
            </p>
            <p className="font-bold text-emerald-800 tabular-nums">
              الرصيد المحقق: {payload.points} نقطة تميز
              {typeof payload.avgScorePct === 'number' ? ` · متوسط الاختبارات: ${payload.avgScorePct}%` : ''}
            </p>
            {payload.badgeTitle && (
              <p className="text-xs font-semibold text-slate-600">الوسام الممنوح: {payload.badgeTitle}</p>
            )}
          </div>

          <div className="pt-8 flex items-center justify-between text-xs text-slate-600 max-w-lg mx-auto gap-4">
            <div>
              <p className="font-bold">تاريخ الاعتماد</p>
              <p className="tabular-nums">{payload.issuedDate}</p>
            </div>
            {payload.certCode && (
              <div className="flex flex-col items-center gap-1">
                <QrCodeSvg
                  value={`${getShareableAppOrigin()}/?verify_cert=${encodeURIComponent(payload.certCode)}`}
                  size={74}
                />
                <span className="font-mono text-[9px] text-slate-500" dir="ltr">
                  {payload.certCode}
                </span>
              </div>
            )}
            <div>
              <p className="font-bold">قائد المنصة</p>
              <p>أ. أحمد أبو — أكاديمية التربوي</p>
            </div>
          </div>
        </div>
      );
    }

    // Standard Exam Certificate
    return (
      <div className="border-8 border-double border-[#C89B3C] p-8 text-center space-y-6 bg-white">
        <div className="space-y-2">
          <p className="text-sm font-bold text-[#9A721C]">
            أكاديمية الدبلومة التربوية · منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
          </p>
          <h1 className="text-3xl font-bold text-[#0A192F]">شهادة تقدير وتفوق علمي</h1>
        </div>

        <p className="text-base text-slate-700 leading-relaxed max-w-xl mx-auto">
          تشهد إدارة القسم التربوي بتفوق والتزام الدارس/ة:
        </p>

        <div className="py-2 border-y-2 border-[#C89B3C]/50 max-w-md mx-auto">
          <p className="text-2xl font-bold text-[#0A192F]">{payload.studentName}</p>
        </div>

        <div className="space-y-1 text-sm text-slate-800">
          <p>
            لاختصاصه وتفوقه في القسم التربوي: <strong>{payload.departmentName}</strong>
          </p>
          <p>
            واجتيازه امتحان: <strong>{payload.examTitle}</strong>
          </p>
          <p className="text-lg font-bold text-emerald-800 pt-2 tabular-nums">
            بتقدير ودرجة: {payload.correctCount} / {payload.totalQuestions} ({payload.scorePct}%)
          </p>
        </div>

        <div className="pt-8 flex items-center justify-between text-xs text-slate-600 max-w-lg mx-auto gap-4">
          <div>
            <p className="font-bold">تاريخ الإصدار</p>
            <p className="tabular-nums">{payload.issuedDate}</p>
          </div>
          {payload.certCode && (
            <div className="flex flex-col items-center gap-1">
              <QrCodeSvg
                value={`${getShareableAppOrigin()}/?verify_cert=${encodeURIComponent(payload.certCode)}`}
                size={74}
              />
              <span className="font-mono text-[9px] text-slate-500" dir="ltr">
                {payload.certCode}
              </span>
            </div>
          )}
          <div>
            <p className="font-bold">إشراف واعتماد</p>
            <p>أ. أحمد أبو — أكاديمية التربوي</p>
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm overflow-y-auto p-3 sm:p-6"
    >
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3.5 shadow-lg border border-slate-200">
          <p className="text-sm font-bold text-slate-900">معاينة الطباعة القياسية (A4)</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
            >
              <Printer className="w-4 h-4 text-[#D4AF37]" />
              <span>طباعة أو حفظ PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700"
            >
              <X className="w-4 h-4" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 shadow-2xl border border-slate-200 print:border-0 print:shadow-none print:p-0">
          {renderContent()}
        </div>
      </div>
    </div>,
    document.body
  );
};
