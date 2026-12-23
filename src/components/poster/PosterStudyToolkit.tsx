import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileDown,
  Layers,
  Loader2,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type {
  PosterDeckBlueprint,
  PosterEdition,
  PosterPage,
  PublishedPosterDeck,
} from '../../types/poster';
import {
  assembleCoverBlueprintFromPosters,
  buildQuickQuizFromDeck,
  extractFlashcardsFromDeck,
  getFlashcardMasteryLocal,
  saveFlashcardMasteryLocal,
} from '../../lib/posterStudyUtils';
import { PosterRenderer, getPosterCanvasDimensions } from './PosterRenderer';
import { normalizeArabicCompare } from '../../services/platformService';

interface PosterFlashcardsModalProps {
  open: boolean;
  onClose: () => void;
  posterId: string;
  title: string;
  blueprint: PosterDeckBlueprint;
  userKey?: string;
}

export const PosterFlashcardsModal: React.FC<PosterFlashcardsModalProps> = ({
  open,
  onClose,
  posterId,
  title,
  blueprint,
  userKey = 'guest',
}) => {
  const allCards = useMemo(() => extractFlashcardsFromDeck(blueprint), [blueprint]);
  const [mastery, setMastery] = useState<Record<string, 'mastered' | 'review'>>({});
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all');
  const [weakFirst, setWeakFirst] = useState<boolean>(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMastery(getFlashcardMasteryLocal(userKey, posterId));
    setCardIdx(0);
    setFlipped(false);
    setFilterMode('all');
    setWeakFirst(false);
  }, [open, posterId, userKey]);

  const cards = useMemo(() => {
    let base = allCards;
    if (filterMode === 'review') {
      const need = allCards.filter((c) => mastery[c.id] !== 'mastered');
      base = need.length > 0 ? need : allCards;
    }
    if (weakFirst) {
      return [...base].sort((a, b) => {
        const rank = (id: string) =>
          mastery[id] === 'review' ? 0 : mastery[id] === 'mastered' ? 2 : 1;
        return rank(a.id) - rank(b.id);
      });
    }
    return base;
  }, [allCards, filterMode, mastery, weakFirst]);

  const activeCard = cards[cardIdx] || cards[0];
  const masteredCount = allCards.filter((c) => mastery[c.id] === 'mastered').length;
  const reviewFlaggedCount = allCards.filter((c) => mastery[c.id] === 'review').length;
  const pct = allCards.length > 0 ? Math.round((masteredCount / allCards.length) * 100) : 0;

  if (!open || !activeCard) return null;

  const markStatus = (status: 'mastered' | 'review') => {
    const next = { ...mastery, [activeCard.id]: status };
    setMastery(next);
    saveFlashcardMasteryLocal(userKey, posterId, next);
    setFlipped(false);
    if (cardIdx < cards.length - 1) {
      setCardIdx((i) => i + 1);
    }
  };

  const speakCard = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'ar-EG';
    utt.rate = 0.98;
    const arVoice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('ar'));
    if (arVoice) utt.voice = arVoice;
    window.speechSynthesis.speak(utt);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
      >
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-display font-bold text-sm sm:text-base text-[#FDE68A] truncate">
              بطاقات الحفظ السريعة (س/ج) — {title}
            </h4>
            <p className="text-[11px] text-slate-300 tabular-nums">
              أحفظت {masteredCount} من {allCards.length} بطاقة ({pct}%)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Progress & Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFilterMode('all');
                  setCardIdx(0);
                  setFlipped(false);
                }}
                className={`rounded-lg px-3 py-1 font-bold border ${
                  filterMode === 'all'
                    ? 'bg-[#0A192F] text-[#FDE68A] border-[#0A192F]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                كل البطاقات ({allCards.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterMode('review');
                  setCardIdx(0);
                  setFlipped(false);
                }}
                className={`rounded-lg px-3 py-1 font-bold border ${
                  filterMode === 'review'
                    ? 'bg-amber-500 text-[#0A192F] border-amber-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                تحتاج مراجعة ({Math.max(0, allCards.length - masteredCount)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeakFirst((v) => !v);
                  setCardIdx(0);
                  setFlipped(false);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold border ${
                  weakFirst
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
                title="ترتيب الأخطاء والبطاقات الصعبة أولاً"
              >
                <Shuffle className="w-3 h-3" />
                <span>الصعبة أولاً {reviewFlaggedCount > 0 ? `(${reviewFlaggedCount})` : ''}</span>
              </button>
            </div>
            <span className="font-mono font-bold text-slate-500 tabular-nums">
              بطاقة {cardIdx + 1} / {cards.length}
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-emerald-500 to-[#C89B3C] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Interactive Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            className={`min-h-[220px] rounded-2xl border-2 p-6 flex flex-col justify-between cursor-pointer transition-all select-none ${
              flipped
                ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/25'
                : 'border-[#C89B3C]/70 bg-gradient-to-br from-slate-50 to-amber-50/40 dark:from-[#0A192F] dark:to-[#13294B]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-[#0A192F] text-[#FDE68A]">
                {flipped ? 'الإجابة النموذجية' : activeCard.badge}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakCard(flipped ? activeCard.back : activeCard.front);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-[11px] font-bold hover:bg-white/70 dark:hover:bg-slate-800"
                title="استماع للبطاقة صوتياً"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>نطق</span>
              </button>
            </div>

            <div className="py-5 text-center">
              <p className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white leading-relaxed">
                {flipped ? activeCard.back : activeCard.front}
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>{flipped ? 'اضغط للعودة للسؤال' : 'اضغط على البطاقة لكشف الإجابة'}</span>
              {mastery[activeCard.id] === 'mastered' && (
                <span className="font-bold text-emerald-600 dark:text-emerald-400">✓ محفوظة</span>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cardIdx === 0}
                onClick={() => {
                  setCardIdx((i) => Math.max(0, i - 1));
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={cardIdx >= cards.length - 1}
                onClick={() => {
                  setCardIdx((i) => Math.min(cards.length - 1, i + 1));
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold disabled:opacity-40"
              >
                <span>التالي</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => markStatus('review')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 text-amber-700 dark:text-amber-300 px-3.5 py-2 text-xs font-bold hover:bg-amber-50 dark:hover:bg-amber-950/30"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تحتاج مراجعة</span>
              </button>
              <button
                type="button"
                onClick={() => markStatus('mastered')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-extrabold hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>حفظتها ✓</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PosterQuickQuizModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  blueprint: PosterDeckBlueprint;
  onCompleted?: (res: { scorePct: number; correctCount: number; totalCount: number }) => void;
}

export const PosterQuickQuizModal: React.FC<PosterQuickQuizModalProps> = ({
  open,
  onClose,
  title,
  blueprint,
  onCompleted,
}) => {
  const questions = useMemo(() => buildQuickQuizFromDeck(blueprint), [blueprint]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [submitted, setSubmitted] = useState<{ scorePct: number; correctCount: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setAnswers({});
    setSecondsLeft(300);
    setSubmitted(null);
  }, [open, title]);

  useEffect(() => {
    if (!open || submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, submitted]);

  const handleSubmit = () => {
    if (submitted || questions.length === 0) return;
    let correct = 0;
    questions.forEach((q) => {
      const chosen = answers[q.id] || '';
      if (chosen && normalizeArabicCompare(chosen) === normalizeArabicCompare(q.correctAnswer)) {
        correct += 1;
      }
    });
    const pct = Math.round((correct / questions.length) * 100);
    setSubmitted({ scorePct: pct, correctCount: correct });
    onCompleted?.({ scorePct: pct, correctCount: correct, totalCount: questions.length });
  };

  useEffect(() => {
    if (open && secondsLeft === 0 && !submitted && questions.length > 0) {
      handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, open, submitted]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
      >
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-display font-bold text-sm sm:text-base text-[#FDE68A] flex items-center gap-2 truncate">
              <Trophy className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span className="truncate">تحدي 5 دقائق على البوستر — {title}</span>
            </h4>
            <p className="text-[11px] text-slate-300">
              {questions.length} أسئلة سريعة لاختبار تثبيتك لأهم نقاط وتريكات البوستر
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-mono font-bold text-[#FDE68A] tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
              {String(secondsLeft % 60).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {submitted && (
            <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 text-center space-y-1">
              <p className="text-lg font-display font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                نتيجة التحدي: {submitted.correctCount} / {questions.length} ({submitted.scorePct}%)
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                {submitted.scorePct >= 80
                  ? 'أداء بطل! أتقنت أفكار وتريكات هذا البوستر بالكامل.'
                  : 'محاولة ممتازة — راجع الإجابات النموذجية بالأسفل ثم أعد التحدي.'}
              </p>
            </div>
          )}

          {questions.length === 0 ? (
            <p className="text-center text-slate-500 py-8">
              لا توجد أسئلة كافية مستخرجة من هذا البوستر بعد — جرب بطاقات الحفظ.
            </p>
          ) : (
            questions.map((q, idx) => {
              const chosen = answers[q.id] || '';
              const isRight =
                submitted !== null &&
                normalizeArabicCompare(chosen) === normalizeArabicCompare(q.correctAnswer);
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    submitted === null
                      ? 'border-slate-200 dark:border-slate-800'
                      : isRight
                      ? 'border-emerald-300 bg-emerald-50/30 dark:bg-emerald-950/15'
                      : 'border-rose-300 bg-rose-50/30 dark:bg-rose-950/15'
                  }`}
                >
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    {idx + 1}. {q.prompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer ${
                          chosen === opt
                            ? 'border-[#C89B3C] bg-amber-50/50 dark:bg-amber-950/25 font-bold'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <input
                          type="radio"
                          disabled={submitted !== null}
                          name={`pquiz_${q.id}`}
                          checked={chosen === opt}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                  {submitted !== null && (
                    <p
                      className={`text-[11px] font-bold ${
                        isRight ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isRight ? '✓ إجابة صحيحة' : `الإجابة الصحيحة: ${q.correctAnswer}`} · {q.explanation}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          {submitted ? (
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setSecondsLeft(300);
                setSubmitted(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة التحدي</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500 tabular-nums">
              أجبت عن {Object.keys(answers).length} / {questions.length}
            </span>
          )}

          {!submitted && questions.length > 0 && (
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-5 py-2 text-xs font-extrabold"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>إنهاء التحدي واحتساب النقاط</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface PosterPdfBookletModalProps {
  open: boolean;
  onClose: () => void;
  availableDecks: PublishedPosterDeck[];
  initialSelectedIds?: string[];
  singleBlueprint?: PosterDeckBlueprint;
  defaultWatermark?: string;
  defaultEdition?: PosterEdition;
  defaultShowQrCode?: boolean;
  defaultQrTargetUrl?: string;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const PosterPdfBookletModal: React.FC<PosterPdfBookletModalProps> = ({
  open,
  onClose,
  availableDecks,
  initialSelectedIds = [],
  singleBlueprint,
  defaultWatermark = 'منصة الأستاذ MR. Ahmed Aboo · نسخة تعليمية محمية',
  defaultEdition = 'full',
  defaultShowQrCode = true,
  defaultQrTargetUrl,
  notify,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [bookletTitle, setBookletTitle] = useState('مذكرة المراجعة الشاملة المجمّعة');
  const [includeAutoCover, setIncludeAutoCover] = useState(true);
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [watermarkText, setWatermarkText] = useState(defaultWatermark);
  const [pdfEdition, setPdfEdition] = useState<PosterEdition>(defaultEdition);
  const [includeQrInPdf, setIncludeQrInPdf] = useState<boolean>(defaultShowQrCode);
  const [exporting, setExporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const pageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!open) return;
    setSelectedIds(
      initialSelectedIds.length > 0
        ? initialSelectedIds
        : availableDecks.slice(0, 4).map((d) => d.id)
    );
    setPdfEdition(defaultEdition);
    setIncludeQrInPdf(defaultShowQrCode);
    setProgressText('');
  }, [open, initialSelectedIds, availableDecks, defaultEdition, defaultShowQrCode]);

  const pagesToRender = useMemo<
    Array<{ key: string; blueprint: PosterDeckBlueprint; page: PosterPage }>
  >(() => {
    if (singleBlueprint) {
      return (singleBlueprint.pages || []).map((page, idx) => ({
        key: `single_${page.id || idx}`,
        blueprint: singleBlueprint,
        page,
      }));
    }
    const chosenDecks = availableDecks.filter((d) => selectedIds.includes(d.id));
    if (chosenDecks.length === 0) return [];
    const list: Array<{ key: string; blueprint: PosterDeckBlueprint; page: PosterPage }> = [];
    if (includeAutoCover && chosenDecks.length > 1) {
      const coverBp = assembleCoverBlueprintFromPosters(chosenDecks, bookletTitle);
      coverBp.pages.forEach((p, idx) => {
        list.push({ key: `cov_${idx}`, blueprint: coverBp, page: p });
      });
    }
    chosenDecks.forEach((d, dIdx) => {
      (d.blueprint?.pages || []).forEach((p, pIdx) => {
        list.push({
          key: `deck_${d.id}_${dIdx}_${pIdx}`,
          blueprint: d.blueprint,
          page: p,
        });
      });
    });
    return list;
  }, [singleBlueprint, availableDecks, selectedIds, includeAutoCover, bookletTitle]);

  const handleGeneratePdf = async () => {
    if (pagesToRender.length === 0) {
      notify?.('error', 'اختر بوستراً واحداً على الأقل لتصديره بصيغة PDF.');
      return;
    }
    setExporting(true);
    try {
      // Wait for fonts & off-screen DOM layout before capturing pages
      if (typeof document !== 'undefined' && 'fonts' in document) {
        await (document as Document & { fonts: { ready: Promise<unknown> } }).fonts.ready.catch(() => {});
      }
      await new Promise((r) => window.setTimeout(r, 220));

      const loadImg = (src: string): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('image_load_failed'));
          img.src = src;
        });

      const firstDims = getPosterCanvasDimensions(pagesToRender[0]?.blueprint?.pageSize);
      const pdf = new jsPDF({
        orientation: firstDims.isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 4;
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;
      const maxSinglePageAspect = availH / availW;

      let pdfPageCount = 0;
      const failedPages: number[] = [];

      for (let i = 0; i < pagesToRender.length; i++) {
        const item = pagesToRender[i];
        setProgressText(`جاري تجهيز صفحة ${i + 1} من ${pagesToRender.length} بجودة كاملة...`);
        const node = pageRefs.current[item.key];
        if (!node) {
          failedPages.push(i + 1);
          continue;
        }

        const dims = getPosterCanvasDimensions(item.blueprint.pageSize);
        let capturedUrl = '';
        for (const ratio of [2, 1.4, 1]) {
          try {
            capturedUrl = await toPng(node, {
              pixelRatio: ratio,
              cacheBust: true,
              width: dims.width,
              height: node.scrollHeight || undefined,
              backgroundColor: '#ffffff',
            });
            if (capturedUrl) break;
          } catch {
            // retry with lower resolution so no page is ever dropped
          }
        }

        if (!capturedUrl) {
          failedPages.push(i + 1);
          continue;
        }

        const img = await loadImg(capturedUrl);
        const imgAspect = img.height / img.width;

        if (imgAspect > maxSinglePageAspect * 1.12) {
          // Tall poster page: slice vertically across consecutive A4 pages so every line stays readable and zero content is clipped
          const sliceCanvas = document.createElement('canvas');
          const sliceCtx = sliceCanvas.getContext('2d');
          const slicePixelHeight = Math.max(200, Math.floor(img.width * maxSinglePageAspect));
          let yOffset = 0;
          while (yOffset < img.height && sliceCtx) {
            const remainingH = img.height - yOffset;
            const currentSliceH = Math.min(slicePixelHeight, remainingH);
            sliceCanvas.width = img.width;
            sliceCanvas.height = currentSliceH;
            sliceCtx.fillStyle = '#ffffff';
            sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sliceCtx.drawImage(
              img,
              0,
              yOffset,
              img.width,
              currentSliceH,
              0,
              0,
              img.width,
              currentSliceH
            );
            const jpegData = sliceCanvas.toDataURL('image/jpeg', 0.92);
            const drawW = availW;
            const drawH = (currentSliceH / img.width) * availW;
            if (pdfPageCount > 0) pdf.addPage();
            pdf.addImage(jpegData, 'JPEG', margin, margin, drawW, drawH, undefined, 'FAST');
            pdfPageCount++;
            yOffset += currentSliceH;
          }
        } else {
          // Standard single A4 page fit (JPEG compressed for fast, reliable large booklets)
          const pageCanvas = document.createElement('canvas');
          const pageCtx = pageCanvas.getContext('2d');
          let drawDataUrl = capturedUrl;
          let format: 'PNG' | 'JPEG' = 'PNG';
          if (pageCtx) {
            pageCanvas.width = img.width;
            pageCanvas.height = img.height;
            pageCtx.fillStyle = '#ffffff';
            pageCtx.fillRect(0, 0, img.width, img.height);
            pageCtx.drawImage(img, 0, 0);
            drawDataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
            format = 'JPEG';
          }
          const ratio = Math.min(availW / img.width, availH / img.height);
          const drawW = img.width * ratio;
          const drawH = img.height * ratio;
          const x = (pageW - drawW) / 2;
          const y = (pageH - drawH) / 2;

          if (pdfPageCount > 0) pdf.addPage();
          pdf.addImage(drawDataUrl, format, x, y, drawW, drawH, undefined, 'FAST');
          pdfPageCount++;
        }
      }

      if (pdfPageCount === 0) {
        notify?.('error', 'تعذر التقاط صفحات المذكرة لإنشاء ملف PDF.');
        return;
      }

      const rawName = singleBlueprint
        ? singleBlueprint.title
        : bookletTitle || 'مذكرة_تعليمية';
      const editionSuffix =
        pdfEdition === 'student_practice'
          ? '_نسخة_الطالب_مفرغة'
          : pdfEdition === 'pocket_revision'
          ? '_ليلة_الامتحان'
          : '';
      const safeFile =
        (rawName.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'poster_booklet') + editionSuffix;
      pdf.save(`${safeFile}.pdf`);

      if (failedPages.length > 0) {
        notify?.(
          'info',
          `تم تحميل PDF (${pdfPageCount} ورقة) — تعذر تضمين الصفحات: ${failedPages.join(', ')}.`
        );
      } else {
        notify?.(
          'success',
          `تم تحميل ملف PDF الكامل (${pagesToRender.length} لوحة / ${pdfPageCount} صفحة A4) بنجاح!`
        );
      }
      onClose();
    } catch {
      notify?.('error', 'تعذر إنشاء ملف PDF. تأكد من عدم وجود قيود على تنزيل الملفات.');
    } finally {
      setExporting(false);
      setProgressText('');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !exporting && onClose()}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
      >
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-display font-bold text-sm sm:text-base text-[#FDE68A] flex items-center gap-2">
              <FileDown className="w-4 h-4 text-[#D4AF37]" />
              <span>
                {singleBlueprint
                  ? `تحميل كتيب PDF: ${singleBlueprint.title}`
                  : 'مُجمّع الوحدة وتصدير مذكرة PDF كاملة بعلامة مائية'}
              </span>
            </h4>
            <p className="text-[11px] text-slate-300">
              يُنشئ ملف PDF حقيقياً يحفظ الألوان والتشكيل والخطوط العربية بدون أي تشويه
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {!singleBlueprint && (
            <>
              <div>
                <label className="block font-bold mb-1">عنوان المذكرة على صفحة الغلاف والفهرس:</label>
                <input
                  type="text"
                  value={bookletTitle}
                  onChange={(e) => setBookletTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>اختر البوسترات المطلوب دمجها في المذكرة ({selectedIds.length} محدد):</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === availableDecks.length
                          ? []
                          : availableDecks.map((d) => d.id)
                      )
                    }
                    className="text-[11px] font-bold text-[#C89B3C] hover:underline"
                  >
                    {selectedIds.length === availableDecks.length ? 'إلغاء تحديد الكل' : 'تحديد الكل'}
                  </button>
                </div>
                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {availableDecks.map((deck) => {
                    const checked = selectedIds.includes(deck.id);
                    return (
                      <label
                        key={deck.id}
                        className="flex items-center justify-between gap-2 p-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                checked ? prev.filter((id) => id !== deck.id) : [...prev, deck.id]
                              )
                            }
                          />
                          <span className="font-bold truncate">{deck.title}</span>
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                          {deck.subject} · {deck.blueprint?.pages?.length || 1} ص
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-3">
            <div>
              <p className="font-bold mb-1.5 text-slate-800 dark:text-slate-100">
                اختر إصدار المذكرة المطبوعة:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'full' as PosterEdition, label: 'نسخة الشرح الكاملة' },
                  { id: 'student_practice' as PosterEdition, label: 'نسخة الطالب (مفرّغة)' },
                  { id: 'pocket_revision' as PosterEdition, label: 'ملخص ليلة الامتحان' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPdfEdition(opt.id)}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-bold transition whitespace-nowrap ${
                      pdfEdition === opt.id
                        ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {!singleBlueprint && (
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAutoCover}
                  onChange={(e) => setIncludeAutoCover(e.target.checked)}
                />
                <span>إضافة غلاف رسمي وفهرس تلقائي للمذكرة المجمّعة</span>
              </label>
            )}
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={includeQrInPdf}
                onChange={(e) => setIncludeQrInPdf(e.target.checked)}
              />
              <span className="inline-flex items-center gap-1">
                <QrCode className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>تضمين كود QR على كل صفحة للوصول المباشر للمنصة والاختبارات</span>
              </span>
            </label>
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={enableWatermark}
                onChange={(e) => setEnableWatermark(e.target.checked)}
              />
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>إضافة علامة مائية لحماية الحقوق على كل صفحة PDF</span>
              </span>
            </label>
            {enableWatermark && (
              <input
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="نص العلامة المائية..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            )}
          </div>

          {progressText && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-[#C89B3C] px-3.5 py-2.5 flex items-center gap-2 font-bold text-[#0A192F] dark:text-[#FDE68A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#C89B3C]" />
              <span>{progressText}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 tabular-nums">
            إجمالي صفحات المذكرة: <strong>{pagesToRender.length}</strong> صفحة
          </span>
          <button
            type="button"
            disabled={exporting || pagesToRender.length === 0}
            onClick={() => void handleGeneratePdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C] px-5 py-2 text-xs font-extrabold disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
            <span>{exporting ? 'جاري تصدير PDF...' : 'تنزيل المذكرة PDF الآن'}</span>
          </button>
        </div>
      </div>

      {/* Hidden high-DPI stage for crisp multi-page PDF capture */}
      {open && (
        <div aria-hidden="true" className="fixed -left-[99999px] top-0 pointer-events-none">
          {pagesToRender.map((item) => {
            const dims = getPosterCanvasDimensions(item.blueprint.pageSize);
            return (
              <div
                key={item.key}
                ref={(el) => {
                  pageRefs.current[item.key] = el;
                }}
                className="relative"
                style={{ width: dims.width }}
              >
                <PosterRenderer
                  blueprint={item.blueprint}
                  page={item.page}
                  showAnswersInline={false}
                  edition={pdfEdition}
                  showQrCode={includeQrInPdf}
                  qrTargetUrl={defaultQrTargetUrl}
                  totalPagesCount={pagesToRender.length}
                />
              {enableWatermark && watermarkText.trim() && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                  <span className="-rotate-24 text-2xl font-display font-black tracking-wide text-[#0A192F]/[0.09] select-none px-6 text-center">
                    {watermarkText}
                  </span>
                </div>
              )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
