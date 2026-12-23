import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  Eye,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  Exam,
  ExamAttempt,
  InteractiveActivity,
  LibraryItem,
  VideoLesson,
} from '../types';

interface SrsCardItem {
  id: string;
  subject: string;
  prompt: string;
  answer: string;
  explanation?: string;
  sourceLabel: string;
}

interface SrsScheduleState {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewDate: string; // YYYY-MM-DD
  lastRating?: 'forgot' | 'hard' | 'mastered';
}

interface AudioTrackItem {
  id: string;
  title: string;
  subject: string;
  kind: 'audio_url' | 'tts';
  audioUrl?: string;
  speechText?: string;
}

interface StudentSmartReviewDeckProps {
  studentId: string;
  attempts: ExamAttempt[];
  exams: Exam[];
  activities: InteractiveActivity[];
  libraryItems: LibraryItem[];
  videoLessons: VideoLesson[];
  onDailyGoalBonus?: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(baseDate);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    now.setDate(now.getDate() + days);
    return now.toISOString().slice(0, 10);
  }
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const StudentSmartReviewDeck: React.FC<StudentSmartReviewDeckProps> = ({
  studentId,
  attempts,
  exams,
  activities,
  libraryItems,
  videoLessons,
  onDailyGoalBonus,
  notify,
}) => {
  const storageKey = `mr_aboo_srs_v1_${studentId || 'guest'}`;
  const todayStr = new Date().toISOString().slice(0, 10);

  const [srsState, setSrsState] = useState<Record<string, SrsScheduleState>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, SrsScheduleState>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setSrsState(raw ? (JSON.parse(raw) as Record<string, SrsScheduleState>) : {});
    } catch {
      setSrsState({});
    }
  }, [storageKey]);

  const persistSrs = (next: Record<string, SrsScheduleState>) => {
    setSrsState(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  // Build review flashcards from (1) wrong exam answers and (2) interactive flashcard activities
  const allCards = useMemo<SrsCardItem[]>(() => {
    const cards: SrsCardItem[] = [];
    const seenPrompt = new Set<string>();

    for (const att of attempts) {
      if (att.status === 'in_progress') continue;
      const ex = exams.find((e) => e.id === att.examId);
      for (const bd of att.questionBreakdown || []) {
        if (bd.isCorrect) continue;
        const prompt = (bd.prompt || '').trim();
        const ans = (bd.correctAnswer || '').trim();
        if (!prompt || !ans || seenPrompt.has(prompt)) continue;
        seenPrompt.add(prompt);
        const qMatch = ex?.questions?.find((q) => q.id === bd.questionId || q.prompt === bd.prompt);
        cards.push({
          id: `mist_${bd.questionId || prompt.slice(0, 20)}`,
          subject: ex?.subject || 'مراجعة الأخطاء',
          prompt,
          answer: ans,
          explanation: qMatch?.explanation,
          sourceLabel: `من خطأ في: ${att.examTitle}`,
        });
      }
    }

    for (const act of activities) {
      if (act.activityType !== 'flashcards' && act.activityType !== 'term_match') continue;
      for (const item of act.items || []) {
        const prompt = (item.label || '').trim();
        const ans = (item.answer || '').trim();
        if (!prompt || !ans || seenPrompt.has(prompt)) continue;
        seenPrompt.add(prompt);
        cards.push({
          id: `act_${act.id}_${item.id}`,
          subject: act.subject,
          prompt,
          answer: ans,
          explanation: item.hint,
          sourceLabel: act.title,
        });
      }
    }

    return cards.slice(0, 80);
  }, [attempts, exams, activities]);

  const dueCards = useMemo(() => {
    return allCards.filter((card) => {
      const st = srsState[card.id];
      if (!st) return true;
      return st.nextReviewDate <= todayStr;
    });
  }, [allCards, srsState, todayStr]);

  const [cardIndex, setCardIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [reviewedTodayCount, setReviewedTodayCount] = useState(0);
  const [bonusClaimedToday, setBonusClaimedToday] = useState(false);

  const activeDeck = dueCards.length > 0 ? dueCards : allCards;
  const currentCard = activeDeck[cardIndex % Math.max(1, activeDeck.length)] || null;

  const handleRateCard = async (rating: 'forgot' | 'hard' | 'mastered') => {
    if (!currentCard) return;
    const prev = srsState[currentCard.id] || {
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewDate: todayStr,
    };

    let nextInterval = 1;
    let nextReps = prev.repetitions;
    let nextEase = prev.easeFactor;

    if (rating === 'forgot') {
      nextReps = 0;
      nextInterval = 1;
      nextEase = Math.max(1.3, prev.easeFactor - 0.2);
    } else if (rating === 'hard') {
      nextReps = Math.max(1, prev.repetitions + 1);
      nextInterval = prev.repetitions === 0 ? 1 : Math.max(2, Math.round(prev.intervalDays * 1.25));
      nextEase = Math.max(1.3, prev.easeFactor - 0.08);
    } else {
      nextReps = prev.repetitions + 1;
      if (nextReps === 1) nextInterval = 2;
      else if (nextReps === 2) nextInterval = 5;
      else nextInterval = Math.round(Math.max(3, prev.intervalDays) * nextEase);
      nextEase = Math.min(2.8, prev.easeFactor + 0.1);
    }

    const updated: Record<string, SrsScheduleState> = {
      ...srsState,
      [currentCard.id]: {
        intervalDays: nextInterval,
        easeFactor: Number(nextEase.toFixed(2)),
        repetitions: nextReps,
        nextReviewDate: addDaysIso(todayStr, nextInterval),
        lastRating: rating,
      },
    };
    persistSrs(updated);
    setShowAnswer(false);
    setCardIndex((i) => (i + 1 >= Math.max(1, activeDeck.length - 1) ? 0 : i + 1));

    const nextReviewed = reviewedTodayCount + 1;
    setReviewedTodayCount(nextReviewed);
    if (nextReviewed >= 5 && !bonusClaimedToday) {
      setBonusClaimedToday(true);
      await onDailyGoalBonus?.();
      notify('success', 'أحسنت! أتممت مراجعة 5 بطاقات بالتكرار المتباعد اليوم.');
    }
  };

  // ---------- Audio Study Playlist (Audio Notes + Arabic Speech Recap) ----------
  const audioTracks = useMemo<AudioTrackItem[]>(() => {
    const list: AudioTrackItem[] = [];
    for (const v of videoLessons) {
      if (v.audioNoteUrl?.trim()) {
        list.push({
          id: `aud_v_${v.id}`,
          title: `ملخص المعلم: ${v.title}`,
          subject: v.subject,
          kind: 'audio_url',
          audioUrl: v.audioNoteUrl.trim(),
        });
      }
    }
    for (const lib of libraryItems) {
      const cleanText = (lib.description || lib.extractedText || '').replace(/\s+/g, ' ').trim();
      if (cleanText.length < 25) continue;
      list.push({
        id: `aud_lib_${lib.id}`,
        title: lib.title,
        subject: lib.subject,
        kind: 'tts',
        speechText: `${lib.title}. ${cleanText.slice(0, 1200)}`,
      });
    }
    for (const card of allCards.slice(0, 12)) {
      list.push({
        id: `aud_card_${card.id}`,
        title: `سؤال وجواب: ${card.prompt.slice(0, 55)}`,
        subject: card.subject,
        kind: 'tts',
        speechText: `السؤال: ${card.prompt}. الإجابة الصحيحة: ${card.answer}. ${card.explanation ? `التوضيح: ${card.explanation}` : ''}`,
      });
    }
    return list;
  }, [videoLessons, libraryItems, allCards]);

  const [trackIdx, setTrackIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const currentTrack = audioTracks[trackIdx] || null;

  const stopAllAudio = () => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
    };
  }, []);

  const playTrackAt = (index: number) => {
    if (audioTracks.length === 0) return;
    const bounded = ((index % audioTracks.length) + audioTracks.length) % audioTracks.length;
    const track = audioTracks[bounded];
    stopAllAudio();
    setTrackIdx(bounded);
    setIsPlaying(true);

    if (track.kind === 'audio_url' && track.audioUrl) {
      window.setTimeout(() => {
        if (audioElRef.current) {
          audioElRef.current.playbackRate = playbackRate;
          void audioElRef.current.play().catch(() => setIsPlaying(false));
        }
      }, 60);
      return;
    }

    if (track.kind === 'tts' && track.speechText && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(track.speechText);
      const voices = window.speechSynthesis.getVoices();
      const arVoice = voices.find((v) => v.lang.startsWith('ar'));
      if (arVoice) utter.voice = arVoice;
      utter.lang = arVoice?.lang || 'ar-EG';
      utter.rate = playbackRate;
      utter.onend = () => {
        if (autoAdvance && bounded + 1 < audioTracks.length) {
          playTrackAt(bounded + 1);
        } else {
          setIsPlaying(false);
        }
      };
      utter.onerror = () => setIsPlaying(false);
      window.speechSynthesis.speak(utter);
    } else {
      notify('info', 'المتصفح الحالي لا يدعم القراءة الصوتية التلقائية.');
      setIsPlaying(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Spaced Repetition Flashcards Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Brain className="w-5 h-5 text-[#C89B3C]" />
              <span>بطاقات التكرار المتباعد (تثبيت الحفظ)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              مستحق للمراجعة اليوم: {dueCards.length} بطاقة · إجمالي البطاقات: {allCards.length}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-2.5 py-1 text-[11px] font-bold tabular-nums">
            <Sparkles className="w-3.5 h-3.5" />
            <span>أنجزت اليوم: {reviewedTodayCount}</span>
          </span>
        </div>

        {!currentCard ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400 space-y-2">
            <BookOpen className="w-8 h-8 mx-auto opacity-40" />
            <p>ستُنشأ بطاقات المراجعة تلقائياً من أخطائك في الامتحانات والأنشطة التفاعلية بمجرد حلها.</p>
          </div>
        ) : (
          <div className="rounded-2xl border-2 border-[#0A192F]/15 dark:border-[#C89B3C]/30 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-bold text-[#9A721C] dark:text-[#D4AF37]">
                {currentCard.subject} · {currentCard.sourceLabel}
              </span>
              <span className="tabular-nums">
                {(cardIndex % activeDeck.length) + 1} / {activeDeck.length}
              </span>
            </div>

            <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed min-h-[56px]">
              {currentCard.prompt}
            </p>

            {showAnswer ? (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/50 p-3 text-xs">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 block mb-1">الإجابة الصحيحة:</span>
                  <p className="font-bold text-slate-900 dark:text-white">{currentCard.answer}</p>
                  {currentCard.explanation && (
                    <p className="text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">{currentCard.explanation}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleRateCard('forgot')}
                    className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 py-2 font-bold"
                  >
                    نسيتها (غداً)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRateCard('hard')}
                    className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 py-2 font-bold"
                  >
                    صعبة (بعد يومين)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRateCard('mastered')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2 font-bold inline-flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>متقنة ✓</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAnswer(true)}
                className="w-full rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-[#D4AF37] py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                <Eye className="w-4 h-4" />
                <span>إظهار الإجابة والشرح</span>
              </button>
            )}
          </div>
        )}

        {Object.keys(srsState).length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                persistSrs({});
                setCardIndex(0);
                setShowAnswer(false);
                notify('info', 'تمت إعادة ضبط جدول التكرار المتباعد.');
              }}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-600"
            >
              <RotateCcw className="w-3 h-3" />
              <span>إعادة تعيين الجدول</span>
            </button>
          </div>
        )}
      </div>

      {/* Sequential Audio Study Playlist */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Headphones className="w-5 h-5 text-[#C89B3C]" />
              <span>قائمة الاستماع الصوتي للمراجعة السريعة</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              استمع لملخصات الحصص والدروس والبطاقات بالتتابع ({audioTracks.length} مقطع)
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <select
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono font-bold"
              title="سرعة القراءة الصوتية"
            >
              <option value={0.9}>0.9x</option>
              <option value={1}>1.0x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
            </select>
            <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] text-slate-500">
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
              />
              <span>تشغيل متتالٍ</span>
            </label>
          </div>
        </div>

        {audioTracks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
            <VolumeX className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p>لا توجد ملخصات صوتية أو نصوص منشورة في المكتبة بعد.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Active Player Controls */}
            <div className="rounded-2xl bg-[#0A192F] text-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-[11px] text-[#D4AF37] font-bold block">
                    {currentTrack?.subject} · {currentTrack?.kind === 'audio_url' ? 'تسجيل المعلم' : 'قراءة صوتية ذكية'}
                  </span>
                  <p className="font-bold text-sm truncate mt-0.5">{currentTrack?.title}</p>
                </div>
                <span className="font-mono text-xs text-[#D4AF37] tabular-nums shrink-0">
                  {trackIdx + 1} / {audioTracks.length}
                </span>
              </div>

              {currentTrack?.kind === 'audio_url' && currentTrack.audioUrl && (
                <audio
                  ref={audioElRef}
                  src={currentTrack.audioUrl}
                  controls
                  onEnded={() => {
                    if (autoAdvance && trackIdx + 1 < audioTracks.length) {
                      playTrackAt(trackIdx + 1);
                    } else {
                      setIsPlaying(false);
                    }
                  }}
                  className="w-full h-8"
                />
              )}

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => playTrackAt(trackIdx - 1)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
                  title="المقطع السابق"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => (isPlaying ? stopAllAudio() : playTrackAt(trackIdx))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-5 py-2 text-xs font-black"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل الاستماع'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => playTrackAt(trackIdx + 1)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
                  title="المقطع التالي"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Track List */}
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              {audioTracks.slice(0, 15).map((tr, idx) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => playTrackAt(idx)}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-right transition-colors ${
                    idx === trackIdx
                      ? 'bg-amber-50/70 dark:bg-amber-950/25 font-bold text-[#0A192F] dark:text-[#D4AF37]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className="truncate flex items-center gap-2">
                    <Volume2 className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                    <span className="truncate">{tr.title}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">{tr.subject}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
