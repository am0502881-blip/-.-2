import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileDown,
  Gauge,
  Image as ImageIcon,
  Layers,
  Loader2,
  Printer,
  Search,
  Square,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { getAuthHeader } from '../../lib/firebase';
import { deletePublishedPosterDeck } from '../../services/platformService';
import type { PosterEdition, PublishedPosterDeck } from '../../types/poster';
import {
  buildAudioNarrationScript,
  getStudiedItemIdsLocal,
  markItemStudiedLocal,
  requestTtsRecapAudio,
} from '../../lib/posterStudyUtils';
import { PosterRenderer } from './PosterRenderer';
import {
  PosterFlashcardsModal,
  PosterPdfBookletModal,
  PosterQuickQuizModal,
} from './PosterStudyToolkit';

interface PublishedPostersGalleryProps {
  posters: PublishedPosterDeck[];
  title?: string;
  subtitle?: string;
  canManage?: boolean;
  emptyText?: string;
  userKey?: string;
  watermarkText?: string;
  onDeleted?: (posterId: string) => void;
  onPosterStudied?: (poster: PublishedPosterDeck) => void;
  onPosterQuizFinished?: (res: {
    poster: PublishedPosterDeck;
    scorePct: number;
    correctCount: number;
    totalCount: number;
  }) => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const PublishedPostersGallery: React.FC<PublishedPostersGalleryProps> = ({
  posters,
  title = 'البوسترات والملخصات المصوّرة المنشورة',
  subtitle = 'استعرض البوسترات مع بطاقات الحفظ، الملخص الصوتي، تحدي الـ 5 دقائق، وتصدير كتيب PDF كامل بعلامة مائية',
  canManage = false,
  emptyText = 'لا توجد بوسترات مصوّرة منشورة لهذا القسم حالياً.',
  userKey = 'portal_user',
  watermarkText,
  onDeleted,
  onPosterStudied,
  onPosterQuizFinished,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [activePoster, setActivePoster] = useState<PublishedPosterDeck | null>(null);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const exportNodeRef = useRef<HTMLDivElement | null>(null);

  // Universal Study Toolkit States (Flashcards, Audio Summary, 5-min Quiz, PDF Booklet)
  const [studiedIds, setStudiedIds] = useState<string[]>(() =>
    getStudiedItemIdsLocal(userKey)
  );
  const [flashcardsPoster, setFlashcardsPoster] = useState<PublishedPosterDeck | null>(null);
  const [quizPoster, setQuizPoster] = useState<PublishedPosterDeck | null>(null);
  const [pdfModalConfig, setPdfModalConfig] = useState<{
    open: boolean;
    singlePoster?: PublishedPosterDeck;
  }>({ open: false });
  const [viewerEdition, setViewerEdition] = useState<PosterEdition>('full');

  // Audio Summary Playback (Real Gemini TTS WAV + Browser Speech fallback)
  const [speakingPosterId, setSpeakingPosterId] = useState<string | null>(null);
  const [audioLoadingId, setAudioLoadingId] = useState<string | null>(null);
  const [audioTrack, setAudioTrack] = useState<{ posterId: string; title: string; url: string } | null>(null);
  const [speechRate, setSpeechRate] = useState<1 | 1.25>(1);

  useEffect(() => {
    setStudiedIds(getStudiedItemIdsLocal(userKey));
  }, [userKey]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const markPosterStudied = (poster: PublishedPosterDeck) => {
    const next = markItemStudiedLocal(userKey, poster.id);
    setStudiedIds(next);
    onPosterStudied?.(poster);
  };

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    posters.forEach((p) => {
      if (p.subject) set.add(p.subject);
    });
    return Array.from(set);
  }, [posters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posters.filter((p) => {
      if (subjectFilter && p.subject !== subjectFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.subject} ${p.grade || ''} ${p.unit || ''} ${p.lesson || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posters, search, subjectFilter]);

  const activePage = useMemo(() => {
    if (!activePoster?.blueprint?.pages?.length) return undefined;
    return activePoster.blueprint.pages[activePageIdx] || activePoster.blueprint.pages[0];
  }, [activePoster, activePageIdx]);

  const handleOpenPoster = (poster: PublishedPosterDeck) => {
    setActivePoster(poster);
    setActivePageIdx(0);
    markPosterStudied(poster);
  };

  const handleToggleAudioSummary = async (poster: PublishedPosterDeck, overrideRate?: 1 | 1.25) => {
    if (speakingPosterId === poster.id && !overrideRate) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingPosterId(null);
      return;
    }

    if (audioTrack?.posterId === poster.id && !overrideRate) {
      setAudioTrack(null);
      return;
    }

    const script = buildAudioNarrationScript(poster.blueprint);
    if (!script) return;
    markPosterStudied(poster);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setAudioLoadingId(poster.id);
    const res = await requestTtsRecapAudio({
      text: script,
      title: poster.title,
      getAuthHeader,
    });
    setAudioLoadingId(null);

    if (!res.fallbackSpeech && res.audioUrl) {
      setAudioTrack({ posterId: poster.id, title: poster.title, url: res.audioUrl });
      setSpeakingPosterId(null);
      notify?.('success', 'تم توليد الشرح الصوتي بالذكاء الاصطناعي وجاهز للاستماع والتنزيل.');
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify?.('info', 'المتصفح الحالي لا يدعم القراءة الصوتية.');
      return;
    }
    const utt = new SpeechSynthesisUtterance(res.spokenText.slice(0, 4200));
    utt.lang = 'ar-EG';
    utt.rate = overrideRate ?? speechRate;
    const arVoice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('ar'));
    if (arVoice) utt.voice = arVoice;
    utt.onend = () => setSpeakingPosterId(null);
    utt.onerror = () => setSpeakingPosterId(null);
    setSpeakingPosterId(poster.id);
    window.speechSynthesis.speak(utt);
  };

  const handleDownloadCurrentPagePng = async () => {
    if (!activePoster || !activePage || !exportNodeRef.current) return;
    setDownloadingPng(true);
    try {
      const dataUrl = await toPng(exportNodeRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        width: 820,
      });
      const link = document.createElement('a');
      const safeName = (activePoster.title || 'poster').replace(/[^\w\u0600-\u06FF-]+/g, '_');
      link.download = `${safeName}_p${activePage.pageNumber}.png`;
      link.href = dataUrl;
      link.click();
      notify?.('success', `تم تنزيل الصفحة ${activePage.pageNumber} بصيغة PNG بنجاح.`);
    } catch {
      notify?.('error', 'تعذر تنزيل الصورة الآن. يمكنك استخدام تصدير كتيب PDF.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handlePrintPoster = () => {
    document.body.setAttribute('data-poster-printing', 'true');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.removeAttribute('data-poster-printing');
      }, 600);
    }, 120);
  };

  const handleDelete = async (poster: PublishedPosterDeck) => {
    setDeletingId(poster.id);
    try {
      await deletePublishedPosterDeck(poster.id, poster.title);
      if (activePoster?.id === poster.id) setActivePoster(null);
      onDeleted?.(poster.id);
      notify?.('success', `تم حذف البوستر "${poster.title}".`);
    } catch {
      notify?.('error', 'تعذر حذف البوستر.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <ImageIcon className="w-4 h-4 text-[#C89B3C]" />
            <span>{title} ({filtered.length})</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في البوسترات..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-2.5 py-1.5 text-xs"
            />
          </div>
          {subjectOptions.length > 1 && (
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              <option value="">كل المواد</option>
              {subjectOptions.map((sub) => (
                <option key={sub} value={sub}>{sub}</option>
              ))}
            </select>
          )}
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => setPdfModalConfig({ open: true })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-extrabold hover:bg-[#D4AF37] whitespace-nowrap"
              title="دمج بوسترات المادة أو الوحدة في مذكرة PDF كاملة بعلامة مائية"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>تجميع وحدة كاملة PDF</span>
            </button>
          )}
        </div>
      </div>

      {audioTrack && (
        <div className="rounded-xl border border-[#C89B3C]/60 bg-amber-50/60 dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-slate-900 dark:text-[#FDE68A] truncate">
              الملخص الصوتي بالذكاء الاصطناعي — {audioTrack.title}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <audio controls autoPlay src={audioTrack.url} className="h-8 max-w-full" />
            <a
              href={audioTrack.url}
              download={`${audioTrack.title.replace(/[^\w\u0600-\u06FF-]+/g, '_')}.wav`}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              <span>تنزيل WAV</span>
            </a>
            <button
              type="button"
              onClick={() => setAudioTrack(null)}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              title="إغلاق المشغل"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((poster) => {
            const isStudied = studiedIds.includes(poster.id);
            const isSpeaking = speakingPosterId === poster.id;
            return (
              <div
                key={poster.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                      {poster.subject} · {poster.pageCount || poster.blueprint?.pages?.length || 1} صفحات
                      {poster.grade ? ` · ${poster.grade}` : ''}
                    </p>
                    {isStudied && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>تمت المذاكرة</span>
                      </span>
                    )}
                  </div>
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white leading-snug">
                    {poster.title}
                  </h4>
                  {(poster.unit || poster.lesson) && (
                    <p className="text-[11px] text-slate-500">
                      {[poster.unit, poster.lesson].filter(Boolean).join(' — ')}
                    </p>
                  )}
                </div>

                {/* Smart Universal Study Micro-Actions */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      markPosterStudied(poster);
                      setFlashcardsPoster(poster);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-2 py-1.5 font-bold hover:border-[#C89B3C]"
                  >
                    <Layers className="w-3 h-3 text-[#C89B3C]" />
                    <span>بطاقات حفظ (س/ج)</span>
                  </button>
                  <button
                    type="button"
                    disabled={audioLoadingId === poster.id}
                    onClick={() => void handleToggleAudioSummary(poster)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 font-bold ${
                      isSpeaking || audioTrack?.posterId === poster.id
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C]'
                    }`}
                  >
                    {audioLoadingId === poster.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isSpeaking ? (
                      <Square className="w-3 h-3" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[#C89B3C]" />
                    )}
                    <span>
                      {audioLoadingId === poster.id
                        ? 'جاري التوليد...'
                        : isSpeaking
                        ? 'إيقاف الصوت'
                        : 'ملخص صوتي'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markPosterStudied(poster);
                      setQuizPoster(poster);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300/80 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-[#FDE68A] px-2 py-1.5 font-bold"
                  >
                    <Trophy className="w-3 h-3 text-[#C89B3C]" />
                    <span>تحدي 5 دقائق</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfModalConfig({ open: true, singlePoster: poster })}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-2 py-1.5 font-bold hover:border-[#C89B3C]"
                  >
                    <FileDown className="w-3 h-3 text-[#C89B3C]" />
                    <span>كتيب PDF</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleOpenPoster(poster)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-[#FDE68A] px-3 py-1.5 text-xs font-bold whitespace-nowrap hover:bg-[#13294b]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>عرض وتنزيل البوستر</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      disabled={deletingId === poster.id}
                      onClick={() => void handleDelete(poster)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 px-2.5 py-1.5 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Interactive Poster Deck Viewer & Downloader */}
      {activePoster && activePage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto no-print"
          onClick={() => setActivePoster(null)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-4"
          >
            {/* Modal Toolbar */}
            <div className="bg-[#0A192F] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-display font-bold text-sm sm:text-base truncate text-[#FDE68A]">
                  {activePoster.title}
                </h4>
                <p className="text-[11px] text-slate-300 truncate">
                  {activePoster.subject} · صفحة {activePageIdx + 1} من {activePoster.blueprint.pages.length}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activePoster.blueprint.pages.length > 1 && (
                  <div className="inline-flex items-center gap-1 rounded-lg bg-white/10 p-1">
                    <button
                      type="button"
                      disabled={activePageIdx === 0}
                      onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
                      className="p-1 rounded hover:bg-white/10 disabled:opacity-40"
                      title="الصفحة السابقة"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="px-2 text-xs font-bold tabular-nums">
                      {activePageIdx + 1} / {activePoster.blueprint.pages.length}
                    </span>
                    <button
                      type="button"
                      disabled={activePageIdx >= activePoster.blueprint.pages.length - 1}
                      onClick={() =>
                        setActivePageIdx((i) =>
                          Math.min(activePoster.blueprint.pages.length - 1, i + 1)
                        )
                      }
                      className="p-1 rounded hover:bg-white/10 disabled:opacity-40"
                      title="الصفحة التالية"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setFlashcardsPoster(activePoster)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-2.5 py-1.5 text-xs font-bold hover:bg-white/10 whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-[#FDE68A]" />
                  <span>بطاقات الحفظ</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleAudioSummary(activePoster)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-2.5 py-1.5 text-xs font-bold hover:bg-white/10 whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#FDE68A]" />
                  <span>{speakingPosterId === activePoster.id ? 'إيقاف الصوت' : 'استماع'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextRate = speechRate === 1 ? 1.25 : 1;
                    setSpeechRate(nextRate);
                    if (speakingPosterId === activePoster.id) {
                      handleToggleAudioSummary(activePoster, nextRate);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-2 py-1.5 text-[11px] font-bold hover:bg-white/10 tabular-nums"
                  title="تغيير سرعة الصوت"
                >
                  <Gauge className="w-3 h-3 text-[#FDE68A]" />
                  <span>{speechRate}x</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuizPoster(activePoster)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/20 text-[#FDE68A] px-2.5 py-1.5 text-xs font-bold hover:bg-[#D4AF37]/30 whitespace-nowrap"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>تحدي 5 دقائق</span>
                </button>

                <button
                  type="button"
                  disabled={downloadingPng}
                  onClick={handleDownloadCurrentPagePng}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-50"
                >
                  {downloadingPng ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>PNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPdfModalConfig({ open: true, singlePoster: activePoster })}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-2.5 py-1.5 text-xs font-bold hover:bg-white/10 whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF كتيب</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintPoster}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-2.5 py-1.5 text-xs font-bold hover:bg-white/10 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePoster(null)}
                  className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
                  title="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Student 3-Edition Switcher Bar */}
            <div className="bg-[#0D1B30] border-b border-white/10 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-300 px-1">اختر نسختك للمذاكرة:</span>
                {[
                  { id: 'full' as PosterEdition, label: 'الشرح الكامل' },
                  { id: 'student_practice' as PosterEdition, label: 'نسخة التدريب (مفرّغة)' },
                  { id: 'pocket_revision' as PosterEdition, label: 'ملخص ليلة الامتحان' },
                ].map((ed) => (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setViewerEdition(ed.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition ${
                      viewerEdition === ed.id
                        ? 'border-[#D4AF37] bg-[#C89B3C] text-[#0A192F]'
                        : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {ed.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-[320px]">
                {activePoster.blueprint.pages.length > 1 ? (
                  activePoster.blueprint.pages.map((pg, idx) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => setActivePageIdx(idx)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap tabular-nums ${
                        idx === activePageIdx
                          ? 'bg-[#C89B3C] text-[#0A192F]'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                    >
                      ص {pg.pageNumber}
                    </button>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    صفحة {activePageIdx + 1} من {activePoster.blueprint.pages.length}
                  </span>
                )}
              </div>
            </div>

            {/* Teacher Voice Note Over Page */}
            {activePage?.teacherAudioDataUrl && (
              <div className="bg-[#0A192F] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#D4AF37]/40 no-print">
                <span className="text-xs font-black text-[#FDE68A] whitespace-nowrap">
                  شرح صوتي من الأستاذ على هذه الصفحة:
                </span>
                <audio
                  controls
                  src={activePage.teacherAudioDataUrl}
                  className="h-8 flex-1 min-w-[200px] max-w-md"
                />
              </div>
            )}

            {/* Responsive Poster Viewport */}
            <div className="bg-slate-200/80 dark:bg-[#071120] p-3 sm:p-5 max-h-[76vh] overflow-auto flex justify-center">
              <div className="w-full max-w-[820px] flex justify-center">
                <div className="origin-top scale-[0.42] sm:scale-[0.68] md:scale-[0.82] lg:scale-95" style={{ width: 820 }}>
                  <PosterRenderer
                    blueprint={activePoster.blueprint}
                    page={activePage}
                    showAnswersInline={false}
                    edition={viewerEdition}
                    showQrCode={activePoster.blueprint.showQrCode ?? true}
                    qrTargetUrl={activePoster.blueprint.qrTargetUrl}
                    totalPagesCount={activePoster.blueprint.pages.length}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Off-screen unscaled export node for crisp PNG capture */}
          <div aria-hidden="true" className="fixed -left-[99999px] top-0 pointer-events-none">
            <PosterRenderer
              blueprint={activePoster.blueprint}
              page={activePage}
              showAnswersInline={false}
              edition={viewerEdition}
              showQrCode={activePoster.blueprint.showQrCode ?? true}
              qrTargetUrl={activePoster.blueprint.qrTargetUrl}
              totalPagesCount={activePoster.blueprint.pages.length}
              forwardRef={(el) => {
                exportNodeRef.current = el;
              }}
            />
          </div>
        </div>
      )}

      {/* Print Container when student/teacher triggers PDF Print from Gallery */}
      {activePoster && (
        <div className="hidden poster-print-container">
          {activePoster.blueprint.pages.map((p, idx) => (
            <div
              key={`gal_print_${p.id}`}
              className={`poster-print-page ${idx > 0 ? 'print-page-break' : ''}`}
            >
              <PosterRenderer
                blueprint={activePoster.blueprint}
                page={p}
                showAnswersInline={false}
                edition={viewerEdition}
                showQrCode={activePoster.blueprint.showQrCode ?? true}
                qrTargetUrl={activePoster.blueprint.qrTargetUrl}
                totalPagesCount={activePoster.blueprint.pages.length}
                includeIllustrations={activePoster.blueprint.includeIllustrations ?? true}
                pageSize={activePoster.blueprint.pageSize || 'a4_portrait'}
              />
            </div>
          ))}
        </div>
      )}

      {/* Interactive Flashcards Modal */}
      {flashcardsPoster && (
        <PosterFlashcardsModal
          open={true}
          onClose={() => setFlashcardsPoster(null)}
          posterId={flashcardsPoster.id}
          title={flashcardsPoster.title}
          blueprint={flashcardsPoster.blueprint}
          userKey={userKey}
        />
      )}

      {/* 5-Minute Poster Quiz Challenge */}
      {quizPoster && (
        <PosterQuickQuizModal
          open={true}
          onClose={() => setQuizPoster(null)}
          title={quizPoster.title}
          blueprint={quizPoster.blueprint}
          onCompleted={(res) => {
            markPosterStudied(quizPoster);
            onPosterQuizFinished?.({
              poster: quizPoster,
              ...res,
            });
          }}
        />
      )}

      {/* Multi-Page Watermarked PDF Booklet Exporter */}
      <PosterPdfBookletModal
        open={pdfModalConfig.open}
        onClose={() => setPdfModalConfig({ open: false })}
        availableDecks={filtered}
        initialSelectedIds={
          pdfModalConfig.singlePoster
            ? [pdfModalConfig.singlePoster.id]
            : filtered.slice(0, 6).map((d) => d.id)
        }
        singleBlueprint={pdfModalConfig.singlePoster?.blueprint}
        defaultWatermark={watermarkText}
        defaultEdition={viewerEdition}
        defaultShowQrCode={activePoster?.blueprint.showQrCode ?? true}
        defaultQrTargetUrl={activePoster?.blueprint.qrTargetUrl}
        notify={notify}
      />
    </div>
  );
};
