import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Mic,
  MicOff,
  Search,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import {
  logAudit,
  makeId,
  saveInteractiveActivity,
  saveLibraryItem,
  saveQuestionBankItem,
} from '../services/platformService';
import {
  QUESTION_TYPES,
  type AiAuditIssue,
  type AiAuditResult,
  type AnalyzeBuildResult,
  type GoogleSearchCitation,
  type QuestionItem,
} from '../types';

export interface AuditPanelProps {
  mode: 'exam' | 'question_bank' | 'library_note' | 'revision';
  title?: string;
  subject?: string;
  grade?: string;
  text?: string;
  items?: Array<{
    id: string;
    type?: string;
    prompt: string;
    options?: string[];
    correctAnswer?: string;
    explanation?: string;
  }>;
  onApplyIssueFix: (issue: AiAuditIssue) => void;
  onApplyAllFixes?: (issues: AiAuditIssue[]) => void;
  onRestoreOriginal?: (origItems?: AuditPanelProps['items'], origText?: string) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  compactLabel?: string;
}

export const GoogleAiAuditPanel: React.FC<AuditPanelProps> = ({
  mode,
  title,
  subject,
  grade,
  text,
  items,
  onApplyIssueFix,
  onApplyAllFixes,
  onRestoreOriginal,
  notify,
  compactLabel,
}) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiAuditResult | null>(null);
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());
  const [snapshotItems, setSnapshotItems] = useState<AuditPanelProps['items'] | undefined>(undefined);
  const [snapshotText, setSnapshotText] = useState<string | undefined>(undefined);
  const [reviewLog, setReviewLog] = useState<Array<{ label: string; decision: string; at: string }>>([]);

  const handleAudit = async () => {
    if ((mode === 'library_note' || mode === 'revision') && (!text || text.trim().length < 15)) {
      notify('error', 'النص قصير جداً للفحص (أضف 15 حرفاً على الأقل).');
      return;
    }
    if ((mode === 'exam' || mode === 'question_bank') && (!items || items.length === 0)) {
      notify('error', 'لا توجد أسئلة لفحصها حالياً.');
      return;
    }
    setLoading(true);
    setAppliedIds(new Set());
    setRejectedIds(new Set());
    setSnapshotItems(items ? items.map((x) => ({ ...x, options: x.options ? [...x.options] : undefined })) : undefined);
    setSnapshotText(text);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/audit-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ mode, title, subject, grade, text, items }),
      });
      const data = (await resp.json()) as AiAuditResult & { error?: string };
      if (!resp.ok) {
        notify('error', data.error || 'تعذر إتمام الفحص الذكي.');
        return;
      }
      setResult(data);
      if (data.issues.length === 0) {
        notify('success', 'تم الفحص عبر المفتش الذكي: المحتوى سليم لغوياً وعلمياً.');
      } else {
        notify('info', `رصد المفتش الذكي ${data.issues.length} ملاحظات مع الأدلة واقتراحات تعديل جاهزة.`);
      }
    } catch {
      notify('error', 'تعذر الاتصال بخدمة التدقيق الذكي. المنصة مستمرة في العمل اليدوي بدون توقف.');
    } finally {
      setLoading(false);
    }
  };

  const applyOne = (issue: AiAuditIssue, idx: number) => {
    const key = `${issue.targetId}_${idx}`;
    onApplyIssueFix(issue);
    setAppliedIds((prev) => new Set(prev).add(key));
    setRejectedIds((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    const at = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    setReviewLog((prev) => [{ label: issue.targetLabel, decision: 'تم اعتماد التعديل', at }, ...prev]);
    void logAudit('اعتماد تعديل المفتش الذكي', `${issue.targetLabel}: ${issue.suggestedFix.slice(0, 100)}`, mode, issue.targetId);
    notify('success', `تم اعتماد التعديل لـ "${issue.targetLabel}"`);
  };

  const rejectOne = (issue: AiAuditIssue, idx: number) => {
    const key = `${issue.targetId}_${idx}`;
    setRejectedIds((prev) => new Set(prev).add(key));
    const at = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    setReviewLog((prev) => [{ label: issue.targetLabel, decision: 'تم رفض الاقتراح', at }, ...prev]);
    void logAudit('رفض اقتراح المفتش الذكي', `${issue.targetLabel}: ${issue.issueDescription.slice(0, 100)}`, mode, issue.targetId);
    notify('info', `تم رفض الاقتراح لـ "${issue.targetLabel}"`);
  };

  const applyAll = () => {
    if (!result || result.issues.length === 0) return;
    if (onApplyAllFixes) {
      onApplyAllFixes(result.issues);
    } else {
      result.issues.forEach((iss) => onApplyIssueFix(iss));
    }
    const allKeys = new Set(result.issues.map((iss, idx) => `${iss.targetId}_${idx}`));
    setAppliedIds(allKeys);
    setRejectedIds(new Set());
    const at = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    setReviewLog((prev) => [{ label: `الكل (${result.issues.length})`, decision: 'اعتماد جماعي للتعديلات', at }, ...prev]);
    void logAudit('اعتماد جماعي للمفتش الذكي', `تم اعتماد ${result.issues.length} تعديلاً في ${title || mode}`, mode);
    notify('success', `تم تطبيق جميع التعديلات المقترحة (${result.issues.length}).`);
  };

  const handleRestoreOriginalVersion = () => {
    if (!onRestoreOriginal) return;
    onRestoreOriginal(snapshotItems, snapshotText);
    setAppliedIds(new Set());
    const at = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    setReviewLog((prev) => [{ label: 'النسخة الأصلية', decision: 'تراجع واستعادة النسخة الأصلية', at }, ...prev]);
    void logAudit('تراجع عن تعديلات المفتش الذكي', `استعادة النسخة الأصلية قبل التعديلات في ${title || mode}`, mode);
    notify('info', 'تمت استعادة النسخة الأصلية قبل التعديل بنجاح.');
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {compactLabel || 'مدقق مساعد جوجل العلمي واللغوي'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              يفحص الأخطاء العلمية والنحوية وتطابق الإجابات ويعرض تعديلاً فورياً بنقرة واحدة
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAudit}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#102A43] text-white px-3.5 py-2 text-xs font-bold disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>{loading ? 'جاري الفحص والتدقيق...' : 'فحص واقتراح تعديلات'}</span>
        </button>
      </div>

      {result && (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              {result.overallStatus === 'clean' || result.issues.length === 0 ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  محتوى سليم ومعتمد
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                  تم رصد {result.issues.length} تعديلات مقترحة
                </span>
              )}
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                تقييم الجودة: {result.scoreOutOf10}/10
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {appliedIds.size > 0 && onRestoreOriginal && (
                <button
                  type="button"
                  onClick={handleRestoreOriginalVersion}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <span>تراجع واستعادة النسخة الأصلية</span>
                </button>
              )}
              {result.issues.length > 1 && (
                <button
                  type="button"
                  onClick={applyAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>اعتماد كل التعديلات</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{result.summary}</p>

          {result.issues.length > 0 && (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {result.issues.map((issue, idx) => {
                const key = `${issue.targetId}_${idx}`;
                const applied = appliedIds.has(key);
                const rejected = rejectedIds.has(key);
                const severityLabel =
                  issue.category ||
                  (issue.severity === 'high'
                    ? 'خطأ مؤكد'
                    : issue.severity === 'medium'
                    ? 'احتمال خطأ'
                    : 'ملاحظة لغوية');
                const severityClass =
                  issue.severity === 'high'
                    ? 'text-red-700 dark:text-red-400'
                    : issue.severity === 'medium'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-300';

                return (
                  <div
                    key={key}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">{issue.targetLabel}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className={`font-semibold ${severityClass}`}>{severityLabel}</span>
                        {issue.confidence && (
                          <span className="text-[10px] text-slate-400">· الثقة: {issue.confidence}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!applied && (
                          <button
                            type="button"
                            disabled={rejected}
                            onClick={() => rejectOne(issue, idx)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                              rejected
                                ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-red-600'
                            }`}
                          >
                            {rejected ? 'مرفوض' : 'رفض'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={applied || rejected}
                          onClick={() => applyOne(issue, idx)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                            applied
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-[#0A192F] hover:bg-[#102A43] text-white disabled:opacity-40'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{applied ? 'تم الاعتماد' : 'اعتماد التعديل'}</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-red-700 dark:text-red-400">الملاحظة: </span>
                      {issue.issueDescription}
                    </p>
                    <p className="text-xs text-slate-800 dark:text-slate-100">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">التصحيح المقترح: </span>
                      {issue.suggestedFix}
                    </p>
                    {(issue.evidence || issue.source) && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 rounded px-2.5 py-1.5 space-y-0.5">
                        {issue.evidence && (
                          <p><strong>الدليل:</strong> {issue.evidence}</p>
                        )}
                        {issue.source && (
                          <p>
                            <strong>المصدر:</strong> {issue.source}
                            {issue.verifiedAt ? ` · (${issue.verifiedAt.slice(0, 10)})` : ''}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {reviewLog.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
              <p className="font-bold text-slate-600 dark:text-slate-300">سجل قرارات المراجعة ({reviewLog.length}):</p>
              {reviewLog.slice(0, 4).map((r, i) => (
                <div key={i} className="flex justify-between">
                  <span>{r.label} — {r.decision}</span>
                  <span className="font-mono">{r.at}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface GoogleWebSearchPanelProps {
  defaultGrade?: string;
  defaultSubject?: string;
  onUseAsPastedText?: (text: string, queryTitle: string) => void;
  onRefresh?: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const GoogleWebSearchPanel: React.FC<GoogleWebSearchPanelProps> = ({
  defaultGrade = 'الصف الأول الإعدادي',
  defaultSubject = 'اللغة العربية',
  onUseAsPastedText,
  onRefresh,
  notify,
}) => {
  const [queryText, setQueryText] = useState('');
  const [grade, setGrade] = useState(defaultGrade);
  const [subject, setSubject] = useState(defaultSubject);
  const [searching, setSearching] = useState(false);
  const [savingLib, setSavingLib] = useState(false);
  const [answer, setAnswer] = useState('');
  const [citations, setCitations] = useState<GoogleSearchCitation[]>([]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!queryText.trim()) return;
    setSearching(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/google-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ query: queryText.trim(), grade, subject }),
      });
      const data = (await resp.json()) as {
        answer?: string;
        citations?: GoogleSearchCitation[];
        error?: string;
      };
      if (!resp.ok) {
        notify('error', data.error || 'تعذر تنفيذ بحث جوجل التعليمي.');
        return;
      }
      setAnswer(data.answer || '');
      setCitations(Array.isArray(data.citations) ? data.citations : []);
    } catch {
      notify('error', 'فشل الاتصال بخدمة البحث عبر جوجل.');
    } finally {
      setSearching(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!answer.trim()) return;
    setSavingLib(true);
    try {
      const stage = grade.includes('الابتدائي')
        ? 'المرحلة الابتدائية'
        : grade.includes('الإعدادي')
        ? 'المرحلة الإعدادية'
        : 'المرحلة الثانوية';
      await saveLibraryItem({
        id: makeId('lib'),
        title: queryText.trim().slice(0, 80) || `بحث جوجل: ${subject}`,
        stage,
        grade,
        system: 'التربية والتعليم',
        subject,
        contentType: 'ملخص',
        extractedText: answer,
        sharedWithStudents: false,
        createdAt: new Date().toISOString(),
      });
      notify('success', 'تم حفظ نتيجة البحث كمذكرة مرجعية في المكتبة التعليمية.');
      await onRefresh?.();
    } finally {
      setSavingLib(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              محرك بحث جوجل التعليمي المباشر (Google Search Grounding)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ابحث في مناهج وزارة التربية والتعليم والمصادر الموثوقة بالمصادر وحوّل النتيجة فوراً لدرس أو امتحان
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSearch} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="المادة (مثلاً: التاريخ)"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs"
          />
          <input
            type="text"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="الصف الدراسي"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="ابحث عن درس أو امتحان أو أحداث تاريخية: مثلاً معاهدة 1936 أو إعراب المنادى للصف الثالث الإعدادي..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-10 pl-4 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !queryText.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-5 py-2.5 text-xs font-bold disabled:opacity-60 whitespace-nowrap"
          >
            <Globe className="w-4 h-4 text-[#D4AF37]" />
            <span>{searching ? 'جاري البحث عبر جوجل...' : 'بحث في جوجل'}</span>
          </button>
        </div>
      </form>

      {answer && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              نتيجة البحث الموثقة من الويب
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {onUseAsPastedText && (
                <button
                  type="button"
                  onClick={() => onUseAsPastedText(answer, queryText)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-bold"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>تحويل النتيجة لدرس وامتحان كامل</span>
                </button>
              )}
              <button
                type="button"
                disabled={savingLib}
                onClick={handleSaveToLibrary}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>{savingLib ? 'جاري الحفظ...' : 'حفظ في المكتبة'}</span>
              </button>
            </div>
          </div>

          <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
            {answer}
          </div>

          {citations.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                المصادر والروابط المرجعية ({citations.length}):
              </p>
              <div className="flex flex-wrap gap-2">
                {citations.map((cit, idx) => (
                  <a
                    key={`${cit.uri}_${idx}`}
                    href={cit.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline max-w-xs truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{cit.title}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface GooglePasteAnalyzerPanelProps {
  initialText?: string;
  onOpenDraftInExamFactory: (draft: {
    title: string;
    subject: string;
    grade: string;
    unit?: string;
    lesson?: string;
    questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
  }) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const GooglePasteAnalyzerPanel: React.FC<GooglePasteAnalyzerPanelProps> = ({
  initialText = '',
  onOpenDraftInExamFactory,
  onRefresh,
  notify,
}) => {
  const [rawText, setRawText] = useState(initialText);
  const [questionCount, setQuestionCount] = useState(8);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([
    'اختر الإجابة الصحيحة',
    'صح وخطأ',
    'أسئلة مقالية',
    'بم تفسر؟',
  ]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeBuildResult | null>(null);
  const [savingAction, setSavingAction] = useState(false);

  // Voice recording -> /api/ai/transcribe-audio
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  React.useEffect(() => {
    if (initialText) setRawText(initialText);
  }, [initialText]);

  const toggleType = (t: string) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t]
    );
  };

  const toggleVoiceRecording = async () => {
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
            const data = (await resp.json()) as { text?: string; error?: string };
            if (resp.ok && data.text) {
              setRawText((prev) => (prev ? `${prev}\n${data.text}` : data.text || ''));
              notify('success', 'تم تفريغ الصوت باللغة العربية وإضافته للنص.');
            } else {
              notify('error', data.error || 'تعذر تفريغ التسجيل الصوتي.');
            }
          } catch {
            notify('error', 'فشل إرسال التسجيل الصوتي.');
          } finally {
            setTranscribing(false);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      notify('info', 'جاري التسجيل الصوتي... اضغط إيقاف عند الانتهاء.');
    } catch {
      notify('error', 'يرجى السماح بصلاحية الميكروفون للتسجيل الصوتي.');
    }
  };

  const handleAnalyze = async () => {
    if (rawText.trim().length < 20) {
      notify('error', 'يرجى لصق نص تعليمي لا يقل عن 20 حرفاً لتحليله.');
      return;
    }
    setAnalyzing(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/analyze-and-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          rawText: rawText.trim(),
          questionCount,
          questionTypes: selectedTypes,
        }),
      });
      const data = (await resp.json()) as AnalyzeBuildResult & { error?: string };
      if (!resp.ok) {
        notify('error', data.error || 'تعذر تحليل النص.');
        return;
      }
      setAnalysis(data);
      notify(
        'success',
        `تم تصنيف النص تلقائياً: ${data.detected.grade} — ${data.detected.subject} (${data.questions.length} سؤال)`
      );
    } catch {
      notify('error', 'فشل الاتصال بخدمة التحليل الذكي.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!analysis) return;
    setSavingAction(true);
    try {
      const fullContent = [
        `ملخص الدرس:\n${analysis.lessonPrep.summary}`,
        `الأهداف التعليمية:\n- ${analysis.lessonPrep.objectives.join('\n- ')}`,
        `أهم المفاهيم:\n- ${analysis.lessonPrep.keyConcepts.join('\n- ')}`,
        `الواجب المقترح:\n${analysis.lessonPrep.homeworkPrompt}`,
        `النص الأصلي:\n${rawText.slice(0, 6000)}`,
      ].join('\n\n');

      await saveLibraryItem({
        id: makeId('lib'),
        title: analysis.detected.title || analysis.detected.lesson,
        stage: analysis.detected.stage,
        grade: analysis.detected.grade,
        system: analysis.detected.system,
        subject: analysis.detected.subject,
        unit: analysis.detected.unit,
        lesson: analysis.detected.lesson,
        contentType: 'شرح',
        description: analysis.lessonPrep.summary.slice(0, 220),
        extractedText: fullContent,
        sharedWithStudents: true,
        createdAt: new Date().toISOString(),
      });
      notify('success', 'تم حفظ الدرس والملخص في المكتبة التعليمية ومشاركته مع الطلاب.');
      await onRefresh();
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveQuestionsToBank = async () => {
    if (!analysis || analysis.questions.length === 0) return;
    setSavingAction(true);
    try {
      for (const q of analysis.questions) {
        await saveQuestionBankItem({
          id: makeId('qb'),
          prompt: q.prompt,
          type: q.type,
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          grade: analysis.detected.grade,
          subject: analysis.detected.subject,
          unit: analysis.detected.unit,
          lesson: analysis.detected.lesson,
          skill: q.skill || 'الفهم والاستيعاب',
          points: q.points || 1,
          difficulty: q.difficulty || 'medium',
          sourceTitle: analysis.detected.title,
          createdAt: new Date().toISOString(),
        });
      }
      notify('success', `تم حفظ ${analysis.questions.length} سؤالاً في بنك الأسئلة.`);
      await onRefresh();
    } finally {
      setSavingAction(false);
    }
  };

  const handlePublishInteractiveActivity = async () => {
    if (!analysis?.interactiveActivityDraft) return;
    setSavingAction(true);
    try {
      await saveInteractiveActivity({
        id: makeId('act'),
        title: analysis.interactiveActivityDraft.title,
        activityType: analysis.interactiveActivityDraft.activityType,
        subject: analysis.detected.subject,
        grade: analysis.detected.grade,
        unit: analysis.detected.unit,
        lesson: analysis.detected.lesson,
        pointsReward: 20,
        items: analysis.interactiveActivityDraft.items,
        published: true,
        createdAt: new Date().toISOString(),
      });
      notify('success', 'تم نشر النشاط التفاعلي في مركز أنشطة الطلاب.');
      await onRefresh();
    } finally {
      setSavingAction(false);
    }
  };

  const quickAuditItems = useMemo(
    () =>
      (analysis?.questions || []).map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
      })),
    [analysis]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            لصق النص التعليمي للتحليل التلقائي وبناء الدرس والأسئلة
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            الصق فقرة من أي كتاب أو مذكرة أو سجلها بصوتك، وسيحدد مساعد جوجل الصف والوحدة والدرس ويقترح أسئلة متنوعة
          </p>
        </div>
        <button
          type="button"
          onClick={toggleVoiceRecording}
          disabled={transcribing}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
            recording
              ? 'bg-red-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C]'
          }`}
        >
          {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#C89B3C]" />}
          <span>
            {transcribing ? 'جاري تفريغ الصوت...' : recording ? 'إيقاف التسجيل' : 'إملاء صوتي باللغة العربية'}
          </span>
        </button>
      </div>

      <textarea
        rows={6}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder="الصق هنا نص الدرس أو الفقرة التعليمية أو أسئلة من ملف خارجي..."
        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUESTION_TYPES.slice(0, 7).map((qt) => {
            const active = selectedTypes.includes(qt);
            return (
              <button
                key={qt}
                type="button"
                onClick={() => toggleType(qt)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {qt}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <span>عدد الأسئلة:</span>
            <input
              type="number"
              min={4}
              max={25}
              value={questionCount}
              onChange={(e) => setQuestionCount(Math.max(4, Math.min(25, Number(e.target.value) || 8)))}
              className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center font-mono tabular-nums"
            />
          </label>
          <button
            type="button"
            disabled={analyzing || rawText.trim().length < 20}
            onClick={handleAnalyze}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-5 py-2.5 text-xs font-bold disabled:opacity-60 whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4 text-[#D4AF37]" />
            <span>{analyzing ? 'جاري التحليل والتصنيف...' : 'تحليل النص وتوليد الأسئلة'}</span>
          </button>
        </div>
      </div>

      {analysis && (
        <div className="rounded-xl border border-[#C89B3C]/60 bg-slate-50/70 dark:bg-slate-900/60 p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <h4 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {analysis.detected.title}
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>{analysis.detected.stage}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#0A192F] dark:text-[#D4AF37]">{analysis.detected.grade}</span>
                <span aria-hidden="true">·</span>
                <span>{analysis.detected.subject}</span>
                <span aria-hidden="true">·</span>
                <span>الوحدة: {analysis.detected.unit || 'عام'}</span>
                <span aria-hidden="true">·</span>
                <span>الدرس: {analysis.detected.lesson}</span>
              </div>
              {analysis.detected.confidenceReason && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  سبب التصنيف التلقائي: {analysis.detected.confidenceReason}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingAction}
                onClick={() =>
                  onOpenDraftInExamFactory({
                    title: analysis.detected.title,
                    subject: analysis.detected.subject,
                    grade: analysis.detected.grade,
                    unit: analysis.detected.unit,
                    lesson: analysis.detected.lesson,
                    questions: analysis.questions,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>فتح في مصنع الامتحانات ({analysis.questions.length})</span>
              </button>
              <button
                type="button"
                disabled={savingAction}
                onClick={handleSaveToLibrary}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold"
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>حفظ كدرس في المكتبة</span>
              </button>
              <button
                type="button"
                disabled={savingAction}
                onClick={handleSaveQuestionsToBank}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
              >
                <span>إضافة الأسئلة للبنك</span>
              </button>
              {analysis.interactiveActivityDraft && (
                <button
                  type="button"
                  disabled={savingAction}
                  onClick={handlePublishInteractiveActivity}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-3 py-2 text-xs font-bold"
                >
                  <span>نشر كنشاط تفاعلي</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <p className="font-bold text-slate-900 dark:text-white">ملخص التحضير الذكي للدرس</p>
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {analysis.lessonPrep.summary}
              </p>
              <p className="font-bold text-slate-900 dark:text-white pt-1">الواجب المنزلي المقترح</p>
              <p className="text-slate-700 dark:text-slate-200">{analysis.lessonPrep.homeworkPrompt}</p>
            </div>
            <div className="space-y-2">
              <p className="font-bold text-slate-900 dark:text-white">الأهداف والمفاهيم الأساسية</p>
              <ul className="list-disc pr-4 space-y-1 text-slate-700 dark:text-slate-200">
                {analysis.lessonPrep.objectives.map((ob, i) => (
                  <li key={i}>{ob}</li>
                ))}
              </ul>
              <p className="font-semibold text-slate-600 dark:text-slate-300 pt-1">
                المفاهيم: {analysis.lessonPrep.keyConcepts.join(' · ')}
              </p>
            </div>
          </div>

          <GoogleAiAuditPanel
            mode="exam"
            title={analysis.detected.title}
            subject={analysis.detected.subject}
            grade={analysis.detected.grade}
            items={quickAuditItems}
            notify={notify}
            compactLabel="تدقيق الأسئلة المستخرجة قبل الاعتماد"
            onApplyIssueFix={(issue) => {
              setAnalysis((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  questions: prev.questions.map((q) =>
                    q.id !== issue.targetId
                      ? q
                      : {
                          ...q,
                          prompt: issue.patchedPrompt || q.prompt,
                          correctAnswer: issue.patchedCorrectAnswer || q.correctAnswer,
                          explanation: issue.patchedExplanation || q.explanation,
                          options: issue.patchedOptions?.length ? issue.patchedOptions : q.options,
                        }
                  ),
                };
              });
            }}
          />

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {analysis.questions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    س{idx + 1} · {q.type} · {q.difficulty === 'easy' ? 'سهل' : q.difficulty === 'hard' ? 'صعب' : 'متوسط'} · {q.skill || 'فهم'}
                  </span>
                </div>
                <p className="font-bold text-slate-900 dark:text-white">{q.prompt}</p>
                {q.options && q.options.length > 0 && (
                  <p className="text-slate-600 dark:text-slate-300">
                    الخيارات: {q.options.join('  |  ')}
                  </p>
                )}
                <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  الإجابة النموذجية: {q.correctAnswer}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const GoogleWebSearchModal: React.FC<{
  open: boolean;
  onClose: () => void;
  defaultGrade?: string;
  defaultSubject?: string;
  onSendTextToExamFactory?: (text: string, title: string) => void;
  onRefresh?: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}> = ({ open, onClose, defaultGrade, defaultSubject, onSendTextToExamFactory, onRefresh, notify }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print">
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            مساعد جوجل للبحث السريع
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <GoogleWebSearchPanel
          defaultGrade={defaultGrade}
          defaultSubject={defaultSubject}
          onUseAsPastedText={
            onSendTextToExamFactory
              ? (text, title) => {
                  onSendTextToExamFactory(text, title);
                  onClose();
                }
              : undefined
          }
          onRefresh={onRefresh}
          notify={notify}
        />
      </div>
    </div>
  );
};
