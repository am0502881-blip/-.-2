import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  RotateCcw,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { EssayAppendixItem } from '../lib/lessonPackExporters';

interface GamePair {
  id: string;
  term: string;
  def: string;
}

interface LessonReviewGameModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  essayAppendix: EssayAppendixItem[];
  quickCards: string[];
  rawText: string;
}

type GameMode = 'match' | 'fill' | 'blitz';

function buildGamePairs(
  essayAppendix: EssayAppendixItem[],
  quickCards: string[],
  rawText: string
): GamePair[] {
  const pairs: GamePair[] = [];
  const seen = new Set<string>();
  const add = (term: string, def: string) => {
    const t = term.trim();
    const d = def.trim();
    if (t.length < 2 || d.length < 5) return;
    const key = t.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({ id: `gp_${pairs.length}`, term: t.slice(0, 110), def: d.slice(0, 160) });
  };

  for (const it of essayAppendix || []) {
    add(it.prompt, it.answer);
  }

  for (const line of (rawText || '').split('\n')) {
    const clean = line.trim().replace(/^[-•*]\s*/, '');
    const colon = clean.indexOf(':');
    if (colon > 2 && colon < 44 && !clean.startsWith('http')) {
      add(clean.slice(0, colon), clean.slice(colon + 1));
    }
  }

  for (const card of quickCards || []) {
    const words = card.trim().split(/\s+/);
    if (words.length >= 5) {
      const splitAt = Math.min(4, Math.floor(words.length / 2));
      add(`${words.slice(0, splitAt).join(' ')} ...`, words.slice(splitAt).join(' '));
    }
  }

  return pairs.slice(0, 24);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const LessonReviewGameModal: React.FC<LessonReviewGameModalProps> = ({
  open,
  onClose,
  title,
  essayAppendix,
  quickCards,
  rawText,
}) => {
  const [mode, setMode] = useState<GameMode>('match');
  const allPairs = useMemo(
    () => buildGamePairs(essayAppendix, quickCards, rawText),
    [essayAppendix, quickCards, rawText]
  );

  // Match game state
  const matchBatch = useMemo(() => allPairs.slice(0, 6), [allPairs]);
  const [shuffledDefs, setShuffledDefs] = useState<GamePair[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [attempts, setAttempts] = useState(0);

  // Fill / Blitz state
  const [qIdx, setQIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [timeLeft, setTimeLeft] = useState(60);

  const scoreKey = useMemo(
    () => `mr_aboo_game_best_${(title || 'lesson').slice(0, 40)}`,
    [title]
  );
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(scoreKey) || 0);
    } catch {
      return 0;
    }
  });

  const advanceTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  };

  const persistBestScore = (candidate: number) => {
    if (candidate > bestScore) {
      setBestScore(candidate);
      try {
        localStorage.setItem(scoreKey, String(candidate));
      } catch {
        // ignore storage errors
      }
    }
  };

  useEffect(() => {
    try {
      setBestScore(Number(localStorage.getItem(scoreKey) || 0));
    } catch {
      setBestScore(0);
    }
  }, [scoreKey]);

  const resetAll = (nextMode?: GameMode) => {
    clearTimers();
    if (nextMode) setMode(nextMode);
    setShuffledDefs(shuffle(matchBatch));
    setSelectedTermId(null);
    setMatchedIds([]);
    setAttempts(0);
    setQIdx(0);
    setScore(0);
    setAnswered(null);
    setFinished(false);
    setTimeLeft(60);
    setWrongFlash(false);
  };

  useEffect(() => {
    if (open) {
      resetAll();
    } else {
      clearTimers();
    }
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, allPairs.length]);

  // Countdown timer for Blitz mode
  useEffect(() => {
    if (!open || mode !== 'blitz' || finished) return;
    if (timeLeft <= 0) {
      setFinished(true);
      if (score > bestScore) {
        setBestScore(score);
        try {
          localStorage.setItem(scoreKey, String(score));
        } catch {
          // ignore
        }
      }
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [open, mode, finished, timeLeft, score, bestScore, scoreKey]);

  const currentQuestion = allPairs[qIdx];
  const currentOptions = useMemo(() => {
    if (!currentQuestion) return [];
    const others = shuffle(allPairs.filter((p) => p.id !== currentQuestion.id))
      .slice(0, 3)
      .map((p) => p.def);
    return shuffle([currentQuestion.def, ...others]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qIdx, allPairs, mode]);

  if (!open) return null;

  const handleMatchPickDef = (defId: string) => {
    if (!selectedTermId || matchedIds.includes(defId)) return;
    setAttempts((a) => a + 1);
    if (selectedTermId === defId) {
      const next = [...matchedIds, defId];
      setMatchedIds(next);
      setSelectedTermId(null);
      if (next.length === matchBatch.length) {
        const nextScore = score + matchBatch.length * 10;
        setScore(nextScore);
        persistBestScore(nextScore);
      }
    } else {
      setWrongFlash(true);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => {
        setWrongFlash(false);
        flashTimerRef.current = null;
      }, 380);
      setSelectedTermId(null);
    }
  };

  const handlePickOption = (opt: string) => {
    if (!currentQuestion || answered !== null || finished) return;
    setAnswered(opt);
    const isRight = opt === currentQuestion.def;
    const nextScore = isRight ? score + 10 : score;
    if (isRight) setScore(nextScore);

    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      if (qIdx + 1 >= allPairs.length) {
        setFinished(true);
        persistBestScore(nextScore);
      } else {
        setQIdx((i) => i + 1);
        setAnswered(null);
      }
    }, mode === 'blitz' ? 350 : 750);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 no-print"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gamepad2 className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div className="min-w-0">
              <h4 className="font-display font-black text-sm sm:text-base text-[#FDE68A] truncate">
                ألعاب المراجعة التفاعلية — {title}
              </h4>
              <p className="text-[11px] text-slate-300 tabular-nums">
                أعلى نتيجة محفوظة: {bestScore} نقطة · {allPairs.length} سؤال جاهز
              </p>
            </div>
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

        {/* Mode Tabs */}
        <div className="px-5 pt-3 flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs">
          {[
            { id: 'match' as GameMode, label: 'لعبة التوصيل', icon: CheckCircle2 },
            { id: 'fill' as GameMode, label: 'أكمل / اختر الإجابة', icon: Trophy },
            { id: 'blitz' as GameMode, label: 'تحدي السرعة (60 ثانية)', icon: Zap },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => resetAll(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-black whitespace-nowrap ${
                  mode === tab.id
                    ? 'bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C]'
                    : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => resetAll()}
            className="mr-auto inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة</span>
          </button>
        </div>

        {/* Game Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {allPairs.length < 2 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-5 text-center font-bold text-amber-900 dark:text-amber-200">
              النص يحتوي على بيانات قليلة جدًا لإنشاء لعبة. أضف جملًا أو تعريفات أكثر (مثل: مصطلح: تعريف).
            </div>
          ) : mode === 'match' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between font-bold text-slate-600 dark:text-slate-300">
                <span>اختر السؤال من اليمين ثم اضغط على إجابته الصحيحة من اليسار</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                  تم توصيل {matchedIds.length} / {matchBatch.length} · محاولات: {attempts}
                </span>
              </div>
              {matchedIds.length === matchBatch.length ? (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-6 text-center space-y-2">
                  <Trophy className="w-10 h-10 text-[#C89B3C] mx-auto" />
                  <p className="text-base font-black text-emerald-900 dark:text-emerald-200">
                    ممتاز! أكملت كل التوصيلات في {attempts} محاولة!
                  </p>
                  <button
                    type="button"
                    onClick={() => resetAll('match')}
                    className="rounded-xl bg-[#0A192F] text-[#FDE68A] px-5 py-2 font-black"
                  >
                    العب مرة أخرى
                  </button>
                </div>
              ) : (
                <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${wrongFlash ? 'opacity-80' : ''}`}>
                  <div className="space-y-2">
                    {matchBatch.map((item) => {
                      const done = matchedIds.includes(item.id);
                      const active = selectedTermId === item.id;
                      return (
                        <button
                          key={`t_${item.id}`}
                          type="button"
                          disabled={done}
                          onClick={() => setSelectedTermId(item.id)}
                          className={`w-full text-right rounded-xl border p-3 font-bold leading-snug transition ${
                            done
                              ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 line-through opacity-75'
                              : active
                              ? 'border-[#C89B3C] bg-[#0A192F] text-[#FDE68A] shadow-sm'
                              : 'border-slate-300 dark:border-slate-700 hover:border-[#C89B3C]'
                          }`}
                        >
                          {item.term}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    {shuffledDefs.map((item) => {
                      const done = matchedIds.includes(item.id);
                      return (
                        <button
                          key={`d_${item.id}`}
                          type="button"
                          disabled={done || !selectedTermId}
                          onClick={() => handleMatchPickDef(item.id)}
                          className={`w-full text-right rounded-xl border p-3 font-semibold leading-snug transition ${
                            done
                              ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 opacity-75'
                              : selectedTermId
                              ? 'border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 hover:border-[#C89B3C]'
                              : 'border-slate-200 dark:border-slate-800 opacity-70'
                          }`}
                        >
                          {item.def}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : finished ? (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-6 text-center space-y-2.5">
              <Trophy className="w-10 h-10 text-[#C89B3C] mx-auto" />
              <p className="text-lg font-black text-emerald-900 dark:text-emerald-200 tabular-nums">
                انتهت الجولة! نتيجتك: {score} نقطة
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                أفضل نتيجة لك في هذا الدرس: {bestScore} نقطة
              </p>
              <button
                type="button"
                onClick={() => resetAll(mode)}
                className="rounded-xl bg-[#0A192F] text-[#FDE68A] px-5 py-2 font-black"
              >
                جرّب تحطيم الرقم القياسي
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span className="tabular-nums">
                  سؤال {qIdx + 1} من {allPairs.length}
                </span>
                <div className="flex items-center gap-3">
                  {mode === 'blitz' && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 tabular-nums ${
                        timeLeft <= 15
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>{timeLeft} ث</span>
                    </span>
                  )}
                  <span className="rounded-full bg-[#0A192F] text-[#FDE68A] px-3 py-1 tabular-nums">
                    النقاط: {score}
                  </span>
                </div>
              </div>
              <div className="rounded-2xl border-2 border-[#C89B3C]/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 text-sm sm:text-base font-black text-slate-900 dark:text-white leading-relaxed">
                {currentQuestion?.term}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {currentOptions.map((opt, idx) => {
                  const isPicked = answered === opt;
                  const isCorrect = opt === currentQuestion?.def;
                  let style = 'border-slate-300 dark:border-slate-700 hover:border-[#C89B3C]';
                  if (answered !== null) {
                    if (isCorrect) style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                    else if (isPicked) style = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={answered !== null}
                      onClick={() => handlePickOption(opt)}
                      className={`text-right rounded-xl border p-3.5 font-bold leading-snug transition ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
