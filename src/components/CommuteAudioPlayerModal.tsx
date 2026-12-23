import React, { useEffect, useState } from 'react';
import { Headphones, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';

interface CommuteTrack {
  title: string;
  text: string;
}

interface CommuteAudioPlayerModalProps {
  open: boolean;
  onClose: () => void;
  tracks: CommuteTrack[];
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const CommuteAudioPlayerModal: React.FC<CommuteAudioPlayerModalProps> = ({
  open,
  onClose,
  tracks,
  notify,
}) => {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);

  const stopSpeech = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setPlaying(false);
  };

  useEffect(() => {
    if (!open) stopSpeech();
    return () => stopSpeech();
  }, [open]);

  if (!open) return null;

  const safeIdx = tracks.length > 0 ? Math.min(idx, tracks.length - 1) : 0;
  const active = tracks[safeIdx] || null;

  const speakTrack = (targetIdx: number) => {
    const tr = tracks[targetIdx];
    if (!tr) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify?.('info', 'متصفحك الحالي لا يدعم القراءة الصوتية.');
      return;
    }
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(`${tr.title}. ${tr.text}`);
    utt.lang = 'ar-EG';
    utt.rate = rate;
    utt.onend = () => {
      if (targetIdx + 1 < tracks.length) {
        setIdx(targetIdx + 1);
        speakTrack(targetIdx + 1);
      } else {
        setPlaying(false);
      }
    };
    utt.onerror = () => setPlaying(false);
    setPlaying(true);
    window.speechSynthesis.speak(utt);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        stopSpeech();
        onClose();
      }}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-[#D4AF37]/60 bg-gradient-to-br from-[#0A192F] to-[#13294B] text-white p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-black text-[#FDE68A]">
            <Headphones className="w-4 h-4" />
            <span>وضع المراجعة الصوتية (في المواصلات)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!active ? (
          <div className="py-8 text-center text-xs text-slate-300">
            لا توجد ملخصات دروس جاهزة للقراءة الصوتية حالياً.
          </div>
        ) : (
          <>
            <div className="rounded-2xl bg-white/10 border border-white/15 p-4 space-y-2 text-center">
              <div className="text-[11px] font-bold text-[#FDE68A] tabular-nums">
                مقطع {idx + 1} من {tracks.length}
              </div>
              <h3 className="text-base font-black text-white">{active.title}</h3>
              <p className="text-xs text-slate-200 leading-relaxed line-clamp-4">{active.text}</p>
            </div>

            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => {
                  const nextIdx = Math.max(0, idx - 1);
                  setIdx(nextIdx);
                  if (playing) speakTrack(nextIdx);
                }}
                className="p-3 rounded-full bg-white/10 hover:bg-white/20"
                title="السابق"
              >
                <SkipForward className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (playing) stopSpeech();
                  else speakTrack(idx);
                }}
                className="w-14 h-14 rounded-full bg-[#D4AF37] text-[#0A192F] flex items-center justify-center shadow-lg hover:brightness-105"
                title={playing ? 'إيقاف مؤقت' : 'تشغيل'}
              >
                {playing ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 mr-[-2px]" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = Math.min(tracks.length - 1, idx + 1);
                  setIdx(nextIdx);
                  if (playing) speakTrack(nextIdx);
                }}
                className="p-3 rounded-full bg-white/10 hover:bg-white/20"
                title="التالي"
              >
                <SkipBack className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] font-bold">
              <span className="text-slate-300">سرعة القراءة:</span>
              {[0.85, 1, 1.25].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRate(r)}
                  className={`px-2.5 py-1 rounded-lg tabular-nums ${
                    rate === r ? 'bg-[#D4AF37] text-[#0A192F]' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
