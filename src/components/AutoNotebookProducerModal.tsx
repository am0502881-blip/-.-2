import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileDown,
  Globe,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  PauseCircle,
  Play,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { safeParseJsonResponse } from '../lib/clipboard';
import { GRADES_BY_STAGE, STAGES, SUBJECTS, type PlatformSettings, type StageType } from '../types';

export interface AutoNotebookExplanationBullet {
  heading: string;
  point: string;
}

export interface AutoNotebookKeyTerm {
  term: string;
  definition: string;
}

export interface AutoNotebookQuestion {
  type: string;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation?: string;
}

export interface AutoNotebookCitation {
  title: string;
  uri: string;
}

export interface AutoNotebookPage {
  pageNumber: number;
  totalPages: number;
  pageTitle: string;
  summary: string;
  curriculumStatusNote?: string;
  explanationBullets: AutoNotebookExplanationBullet[];
  keyTerms: AutoNotebookKeyTerm[];
  examQuestions: AutoNotebookQuestion[];
  imageDataUrl?: string | null;
  imageCaption?: string;
  imageNotice?: string;
  citations: AutoNotebookCitation[];
  grounded: boolean;
  dateIso: string;
  dateArabic: string;
}

export interface SavedAutoNotebook {
  id: string;
  createdAt: string;
  title: string;
  subject: string;
  stage: string;
  grade: string;
  teacherName: string;
  pages: AutoNotebookPage[];
}

interface AutoNotebookProducerModalProps {
  open: boolean;
  onClose: () => void;
  settings?: PlatformSettings;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const HISTORY_KEY = 'mr_aboo_auto_notebooks_v1';
const COOLDOWN_SECONDS = 3;

function splitTextIntoPages(rawText: string, maxCharsPerPage = 1200): string[] {
  const normalized = (rawText || '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  // 1. Respect explicit form-feed or page markers emitted by PDF/DOCX extraction
  const markerRegex = /\f|\n\s*(?:={2,}\s*صفح[ةه]\s*\d+[^=\n]*={2,}|---\s*صفح[ةه]\s*\d+[^-\n]*---|\[\s*صفح[ةه]\s*\d+[^\]]*\])\s*\n/iu;
  if (markerRegex.test(normalized)) {
    const byMarker = normalized
      .split(markerRegex)
      .map((s) => s.trim())
      .filter((s) => s.length >= 15);
    if (byMarker.length > 0) {
      // Sub-split any overly massive single page so nothing gets truncated
      const result: string[] = [];
      for (const page of byMarker) {
        if (page.length <= maxCharsPerPage * 2.2) {
          result.push(page);
        } else {
          result.push(...splitByParagraphs(page, maxCharsPerPage));
        }
      }
      return result;
    }
  }

  return splitByParagraphs(normalized, maxCharsPerPage);
}

function splitByParagraphs(text: string, maxChars: number): string[] {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushLines = (block: string) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (current && current.length + line.length + 1 > maxChars) {
        chunks.push(current.trim());
        current = line;
      } else {
        current = current ? `${current}\n${line}` : line;
      }
    }
  };

  for (const block of blocks) {
    if (block.length > maxChars) {
      pushLines(block);
    } else if (current && current.length + block.length + 2 > maxChars) {
      chunks.push(current.trim());
      current = block;
    } else {
      current = current ? `${current}\n\n${block}` : block;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function loadHistory(): SavedAutoNotebook[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedAutoNotebook[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedAutoNotebook[]): SavedAutoNotebook[] {
  const trimmed = items.slice(0, 6);
  for (let limit = trimmed.length; limit >= 1; limit--) {
    try {
      const candidate = trimmed.slice(0, limit);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(candidate));
      return candidate;
    } catch {
      // retry with fewer entries (especially if base64 images are large)
    }
  }
  // Fallback: save metadata/text without heavy base64 images
  try {
    const stripped = trimmed.slice(0, 4).map((nb) => ({
      ...nb,
      pages: nb.pages.map((p) => ({ ...p, imageDataUrl: null })),
    }));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(stripped));
    return stripped;
  } catch {
    return trimmed;
  }
}

export const AutoNotebookProducerModal: React.FC<AutoNotebookProducerModalProps> = ({
  open,
  onClose,
  settings,
  notify,
}) => {
  const defaultStage: StageType = STAGES.includes('المرحلة الإعدادية')
    ? 'المرحلة الإعدادية'
    : STAGES[0];
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<StageType>(defaultStage);
  const [grade, setGrade] = useState<string>(
    GRADES_BY_STAGE[defaultStage]?.[2] || GRADES_BY_STAGE[defaultStage]?.[0] || ''
  );
  const [subject, setSubject] = useState<string>(
    settings?.subjects?.[0] || SUBJECTS[0] || 'الدراسات الاجتماعية'
  );
  const [rawText, setRawText] = useState('');
  const [urlsText, setUrlsText] = useState('');
  const [enableWebSearch, setEnableWebSearch] = useState(true);
  const [enableImages, setEnableImages] = useState(false);
  const [questionsPerPage, setQuestionsPerPage] = useState(5);
  const [showAnswers, setShowAnswers] = useState(true);

  const [extracting, setExtracting] = useState(false);
  const [running, setRunning] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [paidImageNoticeShown, setPaidImageNoticeShown] = useState(false);

  const [pages, setPages] = useState<AutoNotebookPage[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<SavedAutoNotebook[]>(() => loadHistory());

  const cancelRef = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  const todayDisplay = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }, []);

  const plannedChunks = useMemo(() => splitTextIntoPages(rawText), [rawText]);
  const parsedUrls = useMemo(
    () =>
      urlsText
        .split(/[\n,\s]+/)
        .map((u) => u.trim())
        .filter((u) => /^https?:\/\//i.test(u))
        .slice(0, 5),
    [urlsText]
  );

  useEffect(() => {
    if (!open) {
      cancelRef.current = true;
    }
  }, [open]);

  if (!open) return null;

  const gradeOptions = GRADES_BY_STAGE[stage] || [];
  const teacherName = settings?.teacherName || 'MR. Ahmed Aboo';
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((pages.length / totalCount) * 100)) : 0;

  const handleStageChange = (nextStage: StageType) => {
    setStage(nextStage);
    const list = GRADES_BY_STAGE[nextStage] || [];
    setGrade(list[0] || '');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setStatusLabel(`جاري قراءة الملف «${file.name}» بالكامل من أول صفحة لآخر صفحة...`);
    try {
      const headers = await getAuthHeader();
      const fd = new FormData();
      fd.append('file', file);
      const resp = await fetch('/api/library/extract', {
        method: 'POST',
        headers: { ...headers },
        body: fd,
      });
      const data = await safeParseJsonResponse<{ extractedText?: string; error?: string; fileName?: string }>(resp);
      if (resp.ok && data.extractedText?.trim()) {
        setRawText((prev) =>
          prev.trim() ? `${prev.trim()}\n\n${data.extractedText!.trim()}` : data.extractedText!.trim()
        );
        if (!title.trim()) {
          setTitle((data.fileName || file.name).replace(/\.[^.]+$/, '').slice(0, 80));
        }
        notify?.('success', `تم استخراج النص كاملاً (${data.extractedText.length.toLocaleString('en-US')} حرف).`);
      } else {
        notify?.('error', data.error || 'تعذر قراءة الملف المرفق.');
      }
    } catch {
      notify?.('error', 'حدث خطأ أثناء رفع أو قراءة الملف.');
    } finally {
      setExtracting(false);
      setStatusLabel('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const sleepWithCountdown = async (seconds: number) => {
    for (let s = seconds; s >= 1; s--) {
      if (cancelRef.current) return;
      setCooldownLeft(s);
      setStatusLabel(`فاصل تلقائي لحماية الحدود المجانية (متبقي ${s} ث)...`);
      await new Promise((r) => window.setTimeout(r, 1000));
    }
    setCooldownLeft(0);
  };

  const handleStartPipeline = async () => {
    const chunks =
      plannedChunks.length > 0
        ? plannedChunks
        : parsedUrls.length > 0 || title.trim().length >= 4
        ? [title.trim() || `شرح شامل ومراجعة ${subject} — ${grade} (منهج 2026/2027)`]
        : [];

    if (chunks.length === 0) {
      notify?.('info', 'ارفع ملف PDF/Word أو الصق النص أو اكتب عنوان الدرس / رابطاً لبدء خط الإنتاج.');
      return;
    }

    const cleanTitle = title.trim() || `${subject} — ${grade} (مذكرة 2026/2027)`;
    cancelRef.current = false;
    setRunning(true);
    setPages([]);
    setTotalCount(chunks.length);
    setCurrentIdx(0);
    setPaidImageNoticeShown(false);
    const builtPages: AutoNotebookPage[] = [];
    let disableImagesForRest = !enableImages;

    try {
      const headers = await getAuthHeader();
      const clientDate = new Date().toISOString();
      const clientTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';

      for (let i = 0; i < chunks.length; i++) {
        if (cancelRef.current) {
          notify?.('info', `تم إيقاف الإنتاج مؤقتاً عند الصفحة ${i} من ${chunks.length}.`);
          break;
        }
        setCurrentIdx(i + 1);
        setStatusLabel(
          `صفحة ${i + 1} من ${chunks.length}: جاري البحث الحي في جوجل، استخراج الشرح، وتوليد أسئلة 2027...`
        );

        const resp = await fetch('/api/production/page-pack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            pageNumber: i + 1,
            totalPages: chunks.length,
            pageText: chunks[i],
            title: cleanTitle,
            subject,
            grade,
            stage,
            sourceUrls: i === 0 ? parsedUrls : [],
            enableWebSearch,
            questionCount: questionsPerPage,
            clientDate,
            clientTimeZone,
          }),
        });

        const data = await safeParseJsonResponse<{
          pageTitle?: string;
          summary?: string;
          curriculumStatusNote?: string;
          explanationBullets?: AutoNotebookExplanationBullet[];
          keyTerms?: AutoNotebookKeyTerm[];
          examQuestions?: AutoNotebookQuestion[];
          imagePrompt?: string;
          imageCaption?: string;
          citations?: AutoNotebookCitation[];
          grounded?: boolean;
          dateIso?: string;
          dateArabic?: string;
          error?: string;
        }>(resp);

        if (!resp.ok) {
          throw new Error(data.error || `تعذر معالجة الصفحة رقم ${i + 1}`);
        }

        let imageDataUrl: string | null = null;
        let imageNotice: string | undefined;

        if (!disableImagesForRest && !cancelRef.current) {
          setStatusLabel(`صفحة ${i + 1} من ${chunks.length}: جاري توليد صورة توضيحية تعليمية (Nano Banana)...`);
          try {
            const imgResp = await fetch('/api/production/generate-image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                prompt: data.imagePrompt,
                aspectRatio: '16:9',
                title: data.pageTitle || cleanTitle,
                subject,
              }),
            });
            const imgData = await safeParseJsonResponse<{
              imageDataUrl?: string | null;
              requiresPaidKey?: boolean;
              imageNotice?: string;
            }>(imgResp);
            imageDataUrl = imgData.imageDataUrl || null;
            imageNotice = imgData.imageNotice;
            if (imgData.requiresPaidKey) {
              disableImagesForRest = true;
              setPaidImageNoticeShown(true);
            }
          } catch {
            imageNotice = 'تعذر توليد الصورة لهذه الصفحة حالياً.';
          }
        }

        const pageObj: AutoNotebookPage = {
          pageNumber: i + 1,
          totalPages: chunks.length,
          pageTitle: data.pageTitle || `${cleanTitle} — صفحة ${i + 1}`,
          summary: data.summary || '',
          curriculumStatusNote: data.curriculumStatusNote || '',
          explanationBullets: Array.isArray(data.explanationBullets) ? data.explanationBullets : [],
          keyTerms: Array.isArray(data.keyTerms) ? data.keyTerms : [],
          examQuestions: Array.isArray(data.examQuestions) ? data.examQuestions : [],
          imageDataUrl,
          imageCaption: data.imageCaption || '',
          imageNotice,
          citations: Array.isArray(data.citations) ? data.citations : [],
          grounded: Boolean(data.grounded),
          dateIso: data.dateIso || new Date().toISOString().slice(0, 10),
          dateArabic: data.dateArabic || todayDisplay,
        };

        builtPages.push(pageObj);
        setPages([...builtPages]);

        // Automatic 3-second cooldown between pages to respect free-tier Rate Limits
        if (i < chunks.length - 1 && !cancelRef.current) {
          await sleepWithCountdown(COOLDOWN_SECONDS);
        }
      }

      if (builtPages.length > 0) {
        const saved: SavedAutoNotebook = {
          id: `anb_${Date.now()}`,
          createdAt: new Date().toISOString(),
          title: cleanTitle,
          subject,
          stage,
          grade,
          teacherName,
          pages: builtPages,
        };
        setHistory((prev) => saveHistory([saved, ...prev]));
        if (!cancelRef.current) {
          notify?.('success', `اكتمل إنتاج المذكرة الكاملة (${builtPages.length} صفحة A4) بنجاح!`);
        }
      }
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'توقف خط الإنتاج بسبب خطأ مؤقت.');
    } finally {
      setRunning(false);
      setCooldownLeft(0);
      setStatusLabel('');
    }
  };

  const handleDownloadPdf = async () => {
    if (pages.length === 0) return;
    setExportingPdf(true);
    try {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        await (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready.catch(() => {});
      }
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < pages.length; i++) {
        const node = pageRefs.current[i];
        if (!node) continue;
        const actualW = node.offsetWidth || 794;
        const actualH = Math.max(1123, node.scrollHeight || 1123);
        const dataUrl = await toPng(node, {
          pixelRatio: 1.8,
          cacheBust: true,
          width: actualW,
          height: actualH,
          backgroundColor: '#FFFFFF',
        });
        if (i > 0) pdf.addPage();
        const ratio = actualH / actualW;
        let drawW = pdfW;
        let drawH = drawW * ratio;
        let drawX = 0;
        if (drawH > pdfH) {
          drawH = pdfH;
          drawW = drawH / ratio;
          drawX = (pdfW - drawW) / 2;
        }
        pdf.addImage(dataUrl, 'PNG', drawX, 0, drawW, drawH, undefined, 'FAST');
      }

      const safeFile = (title.trim() || subject || 'notebook').replace(/[^\w\u0600-\u06FF-]+/g, '_');
      pdf.save(`${safeFile}_مذكرة_A4_2027.pdf`);
      notify?.('success', `تم تحميل المذكرة كاملة (${pages.length} صفحة A4 Portrait) بنجاح!`);
    } catch {
      notify?.('error', 'تعذر إنشاء ملف PDF الآن — يمكنك استخدام زر الطباعة المباشرة كبديل فوري.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm overflow-y-auto p-2 sm:p-5 print:static print:bg-white print:p-0 print:overflow-visible"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="mx-auto w-full max-w-5xl rounded-2xl border border-[#C89B3C]/60 bg-[#F8F6F1] dark:bg-[#0B1628] shadow-2xl overflow-hidden my-2 print:max-w-none print:rounded-none print:border-0 print:shadow-none print:bg-white print:my-0"
      >
        {/* Top Header */}
        <div className="bg-[#1E3A5F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#B59449] text-[#0A192F] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-display font-black text-[#FDE68A] truncate">
                نظام الإنتاج الآلي المتكامل — مذكرات A4 (2026 / 2027)
              </h3>
              <p className="text-[11px] text-slate-200 truncate">
                بحث جوجل الحي + قراءة الروابط + تقسيم صفحة بصفحة (فاصل 3 ث) + شرح + أسئلة 2027 + صور تعليمية
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-3 py-1.5 text-[11px] font-bold text-[#FDE68A] hover:bg-white/10"
              >
                <History className="w-3.5 h-3.5" />
                <span>السجل ({history.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
                onClose();
              }}
              className="p-2 rounded-xl border border-white/20 hover:bg-white/10"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-xs print:p-0 print:space-y-0">
          {/* History Drawer */}
          {historyOpen && (
            <div className="no-print rounded-xl border border-[#C89B3C]/50 bg-white dark:bg-slate-900 p-3 space-y-2">
              <p className="font-black text-[#1E3A5F] dark:text-[#FDE68A]">
                المذكرات المنتجة سابقاً (اضغط للفتح والطباعة فوراً):
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(item.title);
                        setSubject(item.subject);
                        setGrade(item.grade);
                        setPages(item.pages);
                        setTotalCount(item.pages.length);
                        setHistoryOpen(false);
                      }}
                      className="text-right min-w-0 flex-1"
                    >
                      <p className="font-black truncate text-slate-900 dark:text-white">{item.title}</p>
                      <p className="text-[10.5px] text-slate-500 tabular-nums">
                        {item.subject} · {item.grade} · {item.pages.length} صفحة A4 · {item.createdAt.slice(0, 10)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = history.filter((h) => h.id !== item.id);
                        setHistory(updated);
                        saveHistory(updated);
                      }}
                      className="p-1.5 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Setup Form */}
          <div className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#FAF8F4] dark:bg-slate-900 border border-[#B59449]/35 rounded-xl px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#1E3A5F] dark:text-[#FDE68A]">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>التاريخ الفعلي المتعرّف عليه تلقائياً: {todayDisplay}</span>
              </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                منهج مصر 2026 / 2027 • الاتصال الآمن عبر الخادم
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="lg:col-span-2">
                <label className="block font-bold mb-1 text-slate-700 dark:text-slate-200">
                  عنوان المذكرة / الدرس
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: تضاريس قارات العالم — منهج 2026/2027"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1 text-slate-700 dark:text-slate-200">المرحلة</label>
                <select
                  value={stage}
                  onChange={(e) => handleStageChange(e.target.value as StageType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1 text-slate-700 dark:text-slate-200">الصف</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
                >
                  {gradeOptions.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold mb-1 text-slate-700 dark:text-slate-200">المادة</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
                >
                  {Array.from(new Set([...(settings?.subjects || []), ...SUBJECTS])).map((sub) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-[#B59449]" />
                  <span>روابط مرجعية يقرأها النظام مباشرة (URL Context — اختياري)</span>
                </label>
                <input
                  type="text"
                  value={urlsText}
                  onChange={(e) => setUrlsText(e.target.value)}
                  placeholder="https://... (يمكن فصل أكثر من رابط بمسافة)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-left"
                  dir="ltr"
                />
              </div>
            </div>

            {/* File upload + Long Textarea */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  الصق النص الكامل أو ارفع ملف PDF / Word / صور (سيُقسّم تلقائياً صفحة بصفحة)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-[#1E3A5F] dark:text-[#FDE68A] tabular-nums">
                    {plannedChunks.length > 0 ? `تم اكتشاف ${plannedChunks.length} صفحة للمعالجة` : 'جاهز للإدخال'}
                  </span>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => void handleFileUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={extracting || running}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] text-[#FDE68A] px-3 py-1.5 font-black disabled:opacity-50"
                  >
                    {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>رفع ملف</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="الصق كامل الكتاب أو المذكرة هنا — أو اكتب عنوان الدرس فقط ليبحث النظام في جوجل ويصمم المذكرة..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs leading-relaxed"
              />
            </div>

            {/* Controls Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableWebSearch}
                    onChange={(e) => setEnableWebSearch(e.target.checked)}
                    className="rounded text-[#B59449]"
                  />
                  <span>بحث جوجل الحي (2026/2027)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableImages}
                    onChange={(e) => setEnableImages(e.target.checked)}
                    className="rounded text-[#B59449]"
                  />
                  <span>صور توضيحية (اختياري — يتطلب مفتاحاً مدفوعاً)</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>أسئلة/صفحة:</span>
                  <select
                    value={questionsPerPage}
                    onChange={(e) => setQuestionsPerPage(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                  >
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                    <option value={6}>6</option>
                    <option value={8}>8</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                {running ? (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-4 py-2.5 font-black"
                  >
                    <PauseCircle className="w-4 h-4" />
                    <span>إيقاف مؤقت</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => void handleStartPipeline()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#B59449] text-[#0A192F] px-5 py-2.5 font-black hover:brightness-105 shadow-sm disabled:opacity-50"
                  >
                    <Play className="w-4 h-4" />
                    <span>بدء خط الإنتاج الآلي الآن ({plannedChunks.length || 1} صفحة)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live Progress Bar */}
            {(running || statusLabel) && (
              <div className="rounded-xl border border-[#B59449]/50 bg-[#FAF8F4] dark:bg-slate-900 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#1E3A5F] dark:text-[#FDE68A]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin text-[#B59449]" />
                    <span>{statusLabel || 'جاري التحضير...'}</span>
                  </span>
                  <span className="tabular-nums">
                    {cooldownLeft > 0
                      ? `انتظار ${cooldownLeft} ث`
                      : `${pages.length} / ${totalCount || 1} (${progressPct}%)`}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#1E3A5F] transition-all duration-300"
                    style={{ width: `${Math.max(4, running && currentIdx > pages.length ? Math.round(((currentIdx - 0.5) / Math.max(1, totalCount)) * 100) : progressPct)}%` }}
                  />
                </div>
              </div>
            )}

            {paidImageNoticeShown && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-2 w-full">
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>
                  تم توليد الشرح والأسئلة لكل الصفحات بنجاح. توليد الصور عبر Nano Banana يحتاج تفعيل مفتاح API مدفوع على الخادم.
                </span>
              </div>
            )}
          </div>

          {/* Export Toolbar */}
          {pages.length > 0 && (
            <div className="no-print rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/25 p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 font-black text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span className="tabular-nums">
                  تم تجهيز {pages.length} صفحة A4 متكاملة — جاهزة للتحميل أو الطباعة
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAnswers((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-slate-100"
                >
                  <Eye className="w-3.5 h-3.5 text-[#B59449]" />
                  <span>{showAnswers ? 'نسخة المعلم (بالإجابات)' : 'نسخة الطالب (بدون إجابات)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F] bg-white dark:bg-slate-900 text-[#1E3A5F] dark:text-[#FDE68A] px-3.5 py-2 font-black"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة A4</span>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] text-[#FDE68A] px-4 py-2 font-black hover:bg-[#162d4a] disabled:opacity-50"
                >
                  {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                  <span>تحميل المذكرة كاملة PDF</span>
                </button>
              </div>
            </div>
          )}

          {/* A4 Portrait Printable Pages */}
          <div className="space-y-5 print:space-y-0 flex flex-col items-center">
            {pages.map((page, idx) => (
              <div
                key={`a4_page_${page.pageNumber}_${idx}`}
                ref={(el) => {
                  pageRefs.current[idx] = el;
                }}
                className="w-full max-w-[794px] min-h-[1123px] bg-white text-[#1E293B] border border-slate-300 shadow-lg rounded-xl overflow-hidden flex flex-col print:w-[210mm] print:min-h-[297mm] print:max-w-none print:rounded-none print:border-0 print:shadow-none"
                style={{ pageBreakAfter: idx < pages.length - 1 ? 'always' : 'auto', breakInside: 'avoid' }}
              >
                {/* Organized A4 Page Header */}
                <div className="bg-[#1E3A5F] text-white border-b-4 border-[#B59449] px-7 py-4 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10.5px] font-bold text-[#FDE68A] block">
                        {subject} • {grade} • منهج 2026 / 2027
                      </span>
                      <h4 className="text-lg font-display font-black leading-snug">
                        {page.pageTitle}
                      </h4>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#B59449] text-[#0A192F] px-3 py-1 text-[11px] font-black tabular-nums">
                      صفحة {page.pageNumber} / {page.totalPages}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/15 text-[11px] font-semibold text-slate-100">
                    <div>اسم الطالب: ....................................................</div>
                    <div className="sm:text-left">التاريخ: {page.dateArabic}</div>
                  </div>
                </div>

                {/* Page Body */}
                <div className="p-7 space-y-4 flex-1 text-[12.5px] leading-relaxed">
                  {(page.summary || page.curriculumStatusNote) && (
                    <div className="rounded-xl bg-[#FAF8F4] border border-[#B59449]/40 border-r-4 border-r-[#B59449] px-4 py-2.5 space-y-1">
                      {page.summary && <p className="font-bold text-[#1E3A5F]">{page.summary}</p>}
                      {page.curriculumStatusNote && (
                        <p className="text-[11px] text-slate-600">{page.curriculumStatusNote}</p>
                      )}
                    </div>
                  )}

                  {/* Generated Educational Illustration / Map / Infographic */}
                  {page.imageDataUrl && (
                    <figure className="rounded-xl border border-slate-200 bg-[#FAF8F4] overflow-hidden">
                      <img
                        src={page.imageDataUrl}
                        alt={page.imageCaption || page.pageTitle}
                        className="w-full max-h-[260px] object-contain bg-white"
                      />
                      {page.imageCaption && (
                        <figcaption className="text-center text-[11px] font-bold text-[#1E3A5F] py-1.5 border-t border-slate-200">
                          {page.imageCaption}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  {/* Organized Explanation Bullet Points */}
                  {page.explanationBullets.length > 0 && (
                    <section className="space-y-2">
                      <h5 className="text-sm font-black text-[#1E3A5F] inline-flex items-center gap-1.5 border-b-2 border-[#B59449]/60 pb-1">
                        <BookOpen className="w-4 h-4 text-[#B59449]" />
                        <span>الشرح المنظم والمبسط</span>
                      </h5>
                      <div className="space-y-2">
                        {page.explanationBullets.map((b, bIdx) => (
                          <div
                            key={bIdx}
                            className="rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2"
                          >
                            {b.heading && (
                              <strong className="text-[#1E3A5F] block mb-0.5">{b.heading}:</strong>
                            )}
                            <p className="text-slate-800">{b.point}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Key Terms Box */}
                  {page.keyTerms.length > 0 && (
                    <section className="rounded-xl bg-[#F2F6F4] border border-[#4D7C6F]/35 p-3.5 space-y-1.5">
                      <h5 className="text-xs font-black text-[#2D5A4E]">أهم المفاهيم والمصطلحات:</h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
                        {page.keyTerms.map((t, tIdx) => (
                          <div key={tIdx} className="bg-white rounded-lg px-2.5 py-1.5 border border-[#4D7C6F]/20">
                            <strong className="text-[#1E3A5F]">{t.term}: </strong>
                            <span className="text-slate-700">{t.definition}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Exam Questions (2027 Specs) */}
                  {page.examQuestions.length > 0 && (
                    <section className="space-y-2 pt-1">
                      <h5 className="text-sm font-black text-[#1E3A5F] border-b-2 border-[#1E3A5F]/20 pb-1">
                        تدريبات وأسئلة طبقاً لمواصفات الورقة الامتحانية 2027
                      </h5>
                      <div className="space-y-2">
                        {page.examQuestions.map((q, qIdx) => (
                          <div key={qIdx} className="rounded-lg border border-slate-200 px-3.5 py-2 space-y-1">
                            <p className="font-bold text-slate-900">
                              <span className="text-[#B59449] ml-1">س{qIdx + 1}</span>
                              {q.type ? <span className="text-[10.5px] text-slate-500 ml-1">[{q.type}]</span> : null}
                              {q.prompt}
                            </p>
                            {Array.isArray(q.options) && q.options.length > 0 && (
                              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11.5px] text-slate-700 pr-3">
                                {q.options.map((opt, oIdx) => (
                                  <span key={oIdx}>• {opt}</span>
                                ))}
                              </div>
                            )}
                            {showAnswers ? (
                              <div className="text-[11px] font-bold text-[#2D5A4E] bg-[#F2F6F4] rounded px-2.5 py-1 mt-1">
                                الإجابة: {q.correctAnswer}
                                {q.explanation ? <span className="font-normal text-slate-600"> — {q.explanation}</span> : null}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400 pt-1">
                                الإجابة: ....................................................................................
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Verified Live Citations */}
                  {page.citations.length > 0 && (
                    <div className="no-print pt-1 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      <span className="font-bold text-slate-500">مصادر البحث الحي:</span>
                      {page.citations.slice(0, 4).map((c, cIdx) => (
                        <a
                          key={cIdx}
                          href={c.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[#1E3A5F] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="truncate max-w-[160px]">{c.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Organized A4 Page Footer */}
                <div className="border-t border-slate-200 bg-[#FAF8F4] px-7 py-2.5 flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>إعداد: {teacherName} — المنصة التعليمية الذكية</span>
                  <span className="tabular-nums text-[#1E3A5F]">
                    صفحة {page.pageNumber} من {page.totalPages}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
