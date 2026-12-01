import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Edit3,
  Layers,
  MapPin,
  RotateCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { InteractiveActivity } from '../types';
import { normalizeArabicCompare } from '../services/platformService';

interface InteractiveActivitiesHubProps {
  activities: InteractiveActivity[];
  completedActivityIds: string[];
  onCompleteActivity: (activity: InteractiveActivity, scorePct: number) => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const InteractiveActivitiesHub: React.FC<InteractiveActivitiesHubProps> = ({
  activities,
  completedActivityIds,
  onCompleteActivity,
  notify,
}) => {
  const [selectedActivity, setSelectedActivity] = useState<InteractiveActivity | null>(null);

  // Map Pin State
  const [activePinIndex, setActivePinIndex] = useState(0);
  const [mapScore, setMapScore] = useState(0);

  // Timeline Order State
  const [orderedIds, setOrderedIds] = useState<string[]>([]);

  // Term Match State
  const [matchSelections, setMatchSelections] = useState<Record<string, string>>({});

  // Flashcard State
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Arabic I'rab State
  const [irabIndex, setIrabIndex] = useState(0);
  const [irabAnswers, setIrabAnswers] = useState<Record<string, string>>({});
  const [irabRevealed, setIrabRevealed] = useState(false);
  const [irabCorrectCount, setIrabCorrectCount] = useState(0);

  // Voice Dictation State
  const [dicIndex, setDicIndex] = useState(0);
  const [dicInputs, setDicInputs] = useState<Record<string, string>>({});
  const [dicRevealed, setDicRevealed] = useState(false);
  const [dicCorrectCount, setDicCorrectCount] = useState(0);
  const [dicRate, setDicRate] = useState<number>(0.85);

  const [submittedResult, setSubmittedResult] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const startActivity = (act: InteractiveActivity) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSelectedActivity(act);
    setSubmittedResult(null);
    setActivePinIndex(0);
    setMapScore(0);
    setCardIndex(0);
    setCardFlipped(false);
    setMatchSelections({});
    setIrabIndex(0);
    setIrabAnswers({});
    setIrabRevealed(false);
    setIrabCorrectCount(0);
    setDicIndex(0);
    setDicInputs({});
    setDicRevealed(false);
    setDicCorrectCount(0);
    if (act.activityType === 'timeline_order') {
      const shuffled = [...act.items].sort(() => Math.random() - 0.5).map((i) => i.id);
      setOrderedIds(shuffled);
    }
  };

  const shuffledAnswersForMatch = useMemo(() => {
    if (!selectedActivity || selectedActivity.activityType !== 'term_match') return [];
    return [...selectedActivity.items]
      .map((i) => i.answer)
      .sort((a, b) => a.localeCompare(b, 'ar'));
  }, [selectedActivity]);

  const finishActivity = async (act: InteractiveActivity, pct: number) => {
    setSubmittedResult(pct);
    await onCompleteActivity(act, pct);
    notify('success', `أحسنت! أنهيت "${act.title}" بنسبة ${pct}% وحصلت على نقاط التميز.`);
  };

  const speakArabicText = (text: string, rate = dicRate) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('info', 'المتصفح الحالي لا يدعم النطق الصوتي المباشر؛ استعن بالتلميح.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ar-EG';
    utterance.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const arVoice = voices.find((v) => v.lang.startsWith('ar'));
    if (arVoice) utterance.voice = arVoice;
    window.speechSynthesis.speak(utterance);
  };

  const renderHighlightedIrabSentence = (sentence: string) => {
    const match = sentence.match(/^(.*?)\[([^\]]+)\](.*)$/);
    if (!match) {
      return <span>{sentence}</span>;
    }
    return (
      <>
        <span>{match[1]}</span>
        <span className="inline-block px-2 py-0.5 mx-1 rounded-lg bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] underline decoration-[#C89B3C] decoration-2 font-extrabold">
          {match[2]}
        </span>
        <span>{match[3]}</span>
      </>
    );
  };

  const renderMapSvg = (region?: InteractiveActivity['mapRegion']) => {
    if (region === 'arab_world') {
      return (
        <svg viewBox="0 0 400 300" className="w-full h-auto select-none">
          <rect x="0" y="0" width="400" height="300" fill="transparent" />
          {/* Mediterranean & Atlantic */}
          <path d="M0,0 L400,0 L400,62 Q290,75 235,64 Q145,50 45,68 L45,190 L0,190 Z" fill="#DBEAFE" opacity="0.7" />
          {/* Arabian Gulf & Indian Ocean */}
          <path d="M315,105 L360,130 L395,180 L395,295 L250,295 L268,238 L335,205 L312,135 Z" fill="#DBEAFE" opacity="0.65" />
          {/* North Africa Arab World */}
          <path
            d="M42,72 L150,58 L215,72 L248,74 L256,165 L235,230 L175,230 L130,200 L42,188 Z"
            fill="#FEF3C7"
            stroke="#0A192F"
            strokeWidth="2"
          />
          {/* Red Sea */}
          <path d="M236,92 L286,216 L272,226 L224,96 Z" fill="#BFDBFE" stroke="#1E3A8A" strokeWidth="1" />
          {/* Levant, Iraq & Arabian Peninsula */}
          <path
            d="M236,74 L305,68 L338,112 L318,140 L345,175 L335,208 L286,225 L236,95 Z"
            fill="#FDE68A"
            stroke="#0A192F"
            strokeWidth="2"
          />
          {/* Nile & Euphrates */}
          <path d="M206,228 Q210,145 206,82" fill="none" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
          <path d="M274,72 Q295,105 316,130" fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" />
          <text x="125" y="34" fontSize="11" fill="#1E3A8A" fontWeight="700">البحر المتوسط</text>
          <text x="108" y="135" fontSize="11" fill="#92400E" fontWeight="700">المغرب العربي ومصر</text>
          <text x="256" y="160" fontSize="10" fill="#92400E" fontWeight="700">شبه الجزيرة العربية</text>
          <text x="335" y="128" fontSize="10" fill="#1E3A8A" fontWeight="700">الخليج</text>
        </svg>
      );
    }

    if (region === 'ancient_world') {
      return (
        <svg viewBox="0 0 400 300" className="w-full h-auto select-none">
          <rect x="0" y="0" width="400" height="300" fill="transparent" />
          {/* Mediterranean Basin */}
          <path d="M0,45 L400,45 L400,150 Q290,145 220,130 Q140,115 40,132 L0,132 Z" fill="#DBEAFE" opacity="0.65" />
          {/* Europe & Al-Andalus */}
          <path d="M35,45 L125,40 L145,88 L95,105 L42,95 Z" fill="#FDE68A" stroke="#0A192F" strokeWidth="2" />
          <path d="M150,35 L265,35 L255,82 L175,85 Z" fill="#FEF3C7" stroke="#0A192F" strokeWidth="1.8" />
          {/* North Africa & Egypt */}
          <path d="M40,128 L220,126 L236,245 L45,245 Z" fill="#FEF3C7" stroke="#0A192F" strokeWidth="2" />
          {/* Sham, Iraq & Hijaz */}
          <path d="M225,85 L345,85 L360,235 L245,250 L225,135 Z" fill="#FDE68A" stroke="#0A192F" strokeWidth="2" />
          <path d="M204,242 L204,130" fill="none" stroke="#2563EB" strokeWidth="3" />
          <path d="M250,90 Q272,115 292,145" fill="none" stroke="#2563EB" strokeWidth="2.5" />
          <text x="58" y="75" fontSize="11" fill="#7C2D12" fontWeight="700">الأندلس</text>
          <text x="115" y="114" fontSize="10" fill="#1E3A8A" fontWeight="700">البحر المتوسط</text>
          <text x="278" y="170" fontSize="11" fill="#7C2D12" fontWeight="700">المشرق والجزيرة</text>
        </svg>
      );
    }

    // Default: Clean stylized SVG Map of Egypt
    return (
      <svg viewBox="0 0 400 360" className="w-full h-auto select-none">
        <rect x="0" y="0" width="400" height="360" fill="transparent" />
        <path d="M0,0 L400,0 L400,60 Q280,52 210,58 Q140,48 0,62 Z" fill="#DBEAFE" opacity="0.7" />
        <path d="M260,82 L305,155 L360,340 L390,340 L330,145 L278,78 Z" fill="#DBEAFE" opacity="0.7" />
        <path
          d="M45,62 L195,58 L250,65 L278,78 L315,72 L300,145 L270,110 L256,82 L272,115 L350,330 L65,330 Z"
          fill="#FEF3C7"
          stroke="#0A192F"
          strokeWidth="2.2"
        />
        <path
          d="M210,330 Q222,250 205,180 Q198,125 204,95 L182,58 M204,95 L224,60"
          fill="none"
          stroke="#2563EB"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <text x="90" y="34" fontSize="11" fill="#1E3A8A" fontWeight="700">البحر المتوسط</text>
        <text x="315" y="210" fontSize="11" fill="#1E3A8A" fontWeight="700">البحر الأحمر</text>
        <text x="155" y="220" fontSize="11" fill="#1D4ED8" fontWeight="600">نهر النيل</text>
      </svg>
    );
  };

  if (selectedActivity) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-display font-bold">{selectedActivity.title}</h3>
            <p className="text-xs text-slate-500">
              {selectedActivity.subject} · {selectedActivity.grade} · مكافأة الإنجاز: {selectedActivity.pointsReward} نقطة
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
              setSelectedActivity(null);
            }}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-semibold"
          >
            عودة للأنشطة
          </button>
        </div>

        {/* 1. Interactive Map Pin Activity (Egypt / Arab World / Ancient World) */}
        {selectedActivity.activityType === 'map_pin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-sky-50/50 dark:bg-slate-900/70 p-4 overflow-hidden">
              {renderMapSvg(selectedActivity.mapRegion)}

              {selectedActivity.items.map((pin, idx) => {
                const isSolved = idx < activePinIndex || submittedResult !== null;
                return (
                  <button
                    key={pin.id}
                    type="button"
                    disabled={submittedResult !== null}
                    onClick={() => {
                      const target = selectedActivity.items[activePinIndex];
                      if (!target) return;
                      const correct = pin.id === target.id;
                      const nextScore = mapScore + (correct ? 1 : 0);
                      setMapScore(nextScore);
                      if (correct) {
                        notify('success', `صحيح! هذا موقع ${pin.answer}.`);
                      } else {
                        notify('error', `هذا موقع ${pin.answer}. المطلوب كان: ${target.answer}.`);
                      }
                      if (activePinIndex + 1 >= selectedActivity.items.length) {
                        const pct = Math.round((nextScore / selectedActivity.items.length) * 100);
                        void finishActivity(selectedActivity, pct);
                      } else {
                        setActivePinIndex((i) => i + 1);
                      }
                    }}
                    style={{ left: `${pin.xPct ?? 50}%`, top: `${pin.yPct ?? 50}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center shadow-md border-2 transition-transform hover:scale-110 ${
                      isSolved
                        ? 'bg-emerald-600 text-white border-white'
                        : 'bg-[#0A192F] text-[#D4AF37] border-[#C89B3C]'
                    }`}
                    title={isSolved ? pin.answer : `موقع ${idx + 1}`}
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-5 space-y-4">
              {submittedResult !== null ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 p-5 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="text-base font-bold">نتيجتك على الخريطة: {submittedResult}%</p>
                  <button
                    type="button"
                    onClick={() => startActivity(selectedActivity)}
                    className="rounded-lg bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
                  >
                    إعادة التحدي
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15 p-5 space-y-3">
                  <p className="text-xs font-bold text-[#8A661B] dark:text-[#D4AF37] tabular-nums">
                    المعلم رقم {activePinIndex + 1} من {selectedActivity.items.length}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    اضغط على الدبوس الصحيح على الخريطة لـ: {selectedActivity.items[activePinIndex]?.label}
                  </p>
                  {selectedActivity.items[activePinIndex]?.hint && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      تلميح: {selectedActivity.items[activePinIndex]?.hint}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. Historical Timeline Ordering */}
        {selectedActivity.activityType === 'timeline_order' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              رتب الأحداث التاريخية التالية من الأقدم إلى الأحدث باستخدام أسهم الترتيب:
            </p>
            <div className="space-y-2">
              {orderedIds.map((id, idx) => {
                const item = selectedActivity.items.find((i) => i.id === id);
                if (!item) return null;
                const isRightSpot = submittedResult !== null && item.orderIndex === idx + 1;
                return (
                  <div
                    key={id}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                      submittedResult !== null
                        ? isRightSpot
                          ? 'border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-red-300 bg-red-50/30 dark:bg-red-950/15'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-[#0A192F] text-[#D4AF37] text-xs font-bold flex items-center justify-center tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-semibold">{item.label}</span>
                    </div>
                    {submittedResult === null && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...orderedIds];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            setOrderedIds(next);
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedIds.length - 1}
                          onClick={() => {
                            const next = [...orderedIds];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            setOrderedIds(next);
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {submittedResult === null ? (
              <button
                type="button"
                onClick={() => {
                  const correct = orderedIds.filter((id, idx) => {
                    const item = selectedActivity.items.find((i) => i.id === id);
                    return item?.orderIndex === idx + 1;
                  }).length;
                  const pct = Math.round((correct / Math.max(1, orderedIds.length)) * 100);
                  void finishActivity(selectedActivity, pct);
                }}
                className="rounded-xl bg-[#0A192F] text-white px-5 py-2.5 text-xs font-bold"
              >
                تحقق من الترتيب الزمني
              </button>
            ) : (
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                دقة الترتيب الزمني: {submittedResult}%
              </p>
            )}
          </div>
        )}

        {/* 3. Term-Definition Matching */}
        {selectedActivity.activityType === 'term_match' && (
          <div className="space-y-4">
            <div className="space-y-3">
              {selectedActivity.items.map((item) => {
                const chosen = matchSelections[item.id] || '';
                const isCorrect = submittedResult !== null && chosen === item.answer;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center ${
                      submittedResult !== null
                        ? isCorrect
                          ? 'border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-red-300 bg-red-50/30 dark:bg-red-950/15'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="font-bold text-sm">{item.label}</p>
                    <select
                      disabled={submittedResult !== null}
                      value={chosen}
                      onChange={(e) =>
                        setMatchSelections((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option value="">اختر التعريف المطابق...</option>
                      {shuffledAnswersForMatch.map((ans) => (
                        <option key={ans} value={ans}>{ans}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            {submittedResult === null ? (
              <button
                type="button"
                onClick={() => {
                  const correct = selectedActivity.items.filter(
                    (i) => matchSelections[i.id] === i.answer
                  ).length;
                  const pct = Math.round((correct / Math.max(1, selectedActivity.items.length)) * 100);
                  void finishActivity(selectedActivity, pct);
                }}
                className="rounded-xl bg-[#0A192F] text-white px-5 py-2.5 text-xs font-bold"
              >
                اعتماد التوصيل
              </button>
            ) : (
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                نسبة التوصيل الصحيح: {submittedResult}%
              </p>
            )}
          </div>
        )}

        {/* 4. Interactive Flashcards & Quick Challenge */}
        {(selectedActivity.activityType === 'flashcards' ||
          selectedActivity.activityType === 'quick_challenge') && (
          <div className="space-y-4">
            {selectedActivity.items[cardIndex] && (
              <div
                onClick={() => setCardFlipped((f) => !f)}
                className="cursor-pointer rounded-2xl border-2 border-[#C89B3C]/60 bg-slate-50 dark:bg-slate-900/70 p-8 text-center min-h-[200px] flex flex-col items-center justify-center gap-3 transition-all"
              >
                <span className="text-xs font-semibold text-[#C89B3C] tabular-nums">
                  بطاقة {cardIndex + 1} من {selectedActivity.items.length} · اضغط لقلب البطاقة
                </span>
                <p className="text-lg font-display font-bold text-slate-900 dark:text-white leading-relaxed">
                  {cardFlipped
                    ? selectedActivity.items[cardIndex].answer
                    : selectedActivity.items[cardIndex].label}
                </p>
                {!cardFlipped && selectedActivity.items[cardIndex].hint && (
                  <p className="text-xs text-slate-500">
                    تلميح: {selectedActivity.items[cardIndex].hint}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={cardIndex === 0}
                onClick={() => {
                  setCardIndex((i) => Math.max(0, i - 1));
                  setCardFlipped(false);
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold disabled:opacity-40"
              >
                البطاقة السابقة
              </button>
              <button
                type="button"
                onClick={() => setCardFlipped((f) => !f)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] px-4 py-2 text-xs font-bold text-amber-800 dark:text-amber-300"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>قلب البطاقة</span>
              </button>
              {cardIndex + 1 < selectedActivity.items.length ? (
                <button
                  type="button"
                  onClick={() => {
                    setCardIndex((i) => i + 1);
                    setCardFlipped(false);
                  }}
                  className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
                >
                  البطاقة التالية
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void finishActivity(selectedActivity, 100)}
                  className="rounded-xl bg-emerald-600 text-white px-5 py-2 text-xs font-bold"
                >
                  إنهاء المراجعة وكسب النقاط
                </button>
              )}
            </div>
          </div>
        )}

        {/* 5. Interactive Arabic I'rab Trainer */}
        {selectedActivity.activityType === 'arabic_irab' && (
          <div className="space-y-4">
            {submittedResult !== null ? (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-lg font-display font-bold tabular-nums">
                  أتممت تدريب الإعراب التفاعلي بنسبة {submittedResult}%
                </p>
                <button
                  type="button"
                  onClick={() => startActivity(selectedActivity)}
                  className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  إعادة التدريب
                </button>
              </div>
            ) : (
              (() => {
                const item = selectedActivity.items[irabIndex];
                if (!item) return null;
                const selectedVal = irabAnswers[item.id] || '';
                const isRight =
                  irabRevealed &&
                  normalizeArabicCompare(selectedVal) === normalizeArabicCompare(item.answer);
                return (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold tabular-nums">
                        جملة {irabIndex + 1} من {selectedActivity.items.length}
                      </span>
                      <span>اختر الإعراب الصحيح للكلمة المظللة</span>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-4 text-base font-bold leading-loose text-slate-900 dark:text-white">
                      {renderHighlightedIrabSentence(item.label)}
                    </div>

                    {item.hint && (
                      <p className="text-xs text-slate-500">تلميح نحوي: {item.hint}</p>
                    )}

                    {item.options && item.options.length > 0 ? (
                      <div className="space-y-2">
                        {item.options.map((opt, idx) => (
                          <label
                            key={idx}
                            className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs cursor-pointer ${
                              selectedVal === opt
                                ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20 font-bold'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <input
                              type="radio"
                              disabled={irabRevealed}
                              name={`irab_${item.id}`}
                              checked={selectedVal === opt}
                              onChange={() =>
                                setIrabAnswers((prev) => ({ ...prev, [item.id]: opt }))
                              }
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <input
                        type="text"
                        disabled={irabRevealed}
                        value={selectedVal}
                        onChange={(e) =>
                          setIrabAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="اكتب الإعراب الكامل للكلمة..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      />
                    )}

                    {irabRevealed && (
                      <div
                        className={`p-3.5 rounded-xl text-xs ${
                          isRight
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/25 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-900 dark:bg-amber-950/25 dark:text-amber-300'
                        }`}
                      >
                        <p className="font-bold">
                          {isRight ? 'إعراب صحيح وممتاز!' : `الإعراب النموذجي: ${item.answer}`}
                        </p>
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      {!irabRevealed ? (
                        <button
                          type="button"
                          disabled={!selectedVal.trim()}
                          onClick={() => {
                            const ok =
                              normalizeArabicCompare(selectedVal) ===
                              normalizeArabicCompare(item.answer);
                            if (ok) setIrabCorrectCount((c) => c + 1);
                            setIrabRevealed(true);
                          }}
                          className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          تحقق من الإعراب
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (irabIndex + 1 < selectedActivity.items.length) {
                              setIrabIndex((i) => i + 1);
                              setIrabRevealed(false);
                            } else {
                              const pct = Math.round(
                                (irabCorrectCount / Math.max(1, selectedActivity.items.length)) * 100
                              );
                              void finishActivity(selectedActivity, pct);
                            }
                          }}
                          className="rounded-xl bg-[#C89B3C] text-[#0A192F] px-5 py-2 text-xs font-bold"
                        >
                          {irabIndex + 1 < selectedActivity.items.length
                            ? 'الجملة التالية'
                            : 'إنهاء التدريب واحتساب النتيجة'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}

        {/* 6. Voice Dictation Trainer */}
        {selectedActivity.activityType === 'voice_dictation' && (
          <div className="space-y-4">
            {submittedResult !== null ? (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-lg font-display font-bold tabular-nums">
                  أتممت الإملاء الصوتي بنسبة {submittedResult}%
                </p>
                <button
                  type="button"
                  onClick={() => startActivity(selectedActivity)}
                  className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  إعادة الإملاء
                </button>
              </div>
            ) : (
              (() => {
                const item = selectedActivity.items[dicIndex];
                if (!item) return null;
                const typedVal = dicInputs[item.id] || '';
                const isExact =
                  dicRevealed &&
                  normalizeArabicCompare(typedVal) === normalizeArabicCompare(item.answer);
                return (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-bold tabular-nums">
                        فقرة إملاء {dicIndex + 1} من {selectedActivity.items.length}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px]">سرعة النطق:</label>
                        <select
                          value={dicRate}
                          onChange={(e) => setDicRate(Number(e.target.value))}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                        >
                          <option value={0.62}>بطيئة (للمبتدئين)</option>
                          <option value={0.85}>متوسطة واضحة</option>
                          <option value={1}>طبيعية</option>
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">{item.label}</p>
                        {item.hint && (
                          <p className="text-xs text-slate-500 mt-1">تلميح: {item.hint}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakArabicText(item.answer, dicRate)}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold"
                      >
                        <Volume2 className="w-4 h-4 text-[#D4AF37]" />
                        <span>استمع للجملة</span>
                      </button>
                    </div>

                    <textarea
                      rows={2}
                      disabled={dicRevealed}
                      value={typedVal}
                      onChange={(e) =>
                        setDicInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="اكتب ما سمعته بدقة إملائية هنا..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
                    />

                    {dicRevealed && (
                      <div
                        className={`p-3.5 rounded-xl text-xs space-y-1 ${
                          isExact
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/25 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-900 dark:bg-amber-950/25 dark:text-amber-300'
                        }`}
                      >
                        <p className="font-bold">
                          {isExact ? 'كتابة إملائية صحيحة!' : 'راجع الرسم الإملائي للجملة:'}
                        </p>
                        <p>النص النموذجي: <strong>{item.answer}</strong></p>
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      {!dicRevealed ? (
                        <button
                          type="button"
                          disabled={!typedVal.trim()}
                          onClick={() => {
                            const ok =
                              normalizeArabicCompare(typedVal) ===
                              normalizeArabicCompare(item.answer);
                            if (ok) setDicCorrectCount((c) => c + 1);
                            setDicRevealed(true);
                          }}
                          className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          تصحيح الإملاء
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (dicIndex + 1 < selectedActivity.items.length) {
                              setDicIndex((i) => i + 1);
                              setDicRevealed(false);
                            } else {
                              const pct = Math.round(
                                (dicCorrectCount / Math.max(1, selectedActivity.items.length)) * 100
                              );
                              void finishActivity(selectedActivity, pct);
                            }
                          }}
                          className="rounded-xl bg-[#C89B3C] text-[#0A192F] px-5 py-2 text-xs font-bold"
                        >
                          {dicIndex + 1 < selectedActivity.items.length
                            ? 'الجملة التالية'
                            : 'إنهاء الإملاء واحتساب النتيجة'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activities.map((act) => {
          const done = completedActivityIds.includes(act.id);
          const Icon =
            act.activityType === 'map_pin'
              ? MapPin
              : act.activityType === 'timeline_order'
              ? Compass
              : act.activityType === 'term_match'
              ? Layers
              : act.activityType === 'arabic_irab'
              ? Edit3
              : act.activityType === 'voice_dictation'
              ? Volume2
              : Sparkles;
          return (
            <div
              key={act.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{act.title}</h4>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {act.subject} · {act.items.length} عناصر · +{act.pointsReward} نقطة
                    </p>
                  </div>
                </div>
                {done && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              </div>

              <button
                type="button"
                onClick={() => startActivity(act)}
                className="w-full rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-2 text-xs font-bold"
              >
                {done ? 'إعادة النشاط التفاعلي' : 'ابدأ النشاط التفاعلي'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
