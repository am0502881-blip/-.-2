import React, { useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void;
  onNotify?: (type: 'success' | 'error' | 'info', msg: string) => void;
  label?: string;
  className?: string;
}

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export const VoiceMicButton: React.FC<VoiceMicButtonProps> = ({
  onTranscript,
  onNotify,
  label,
  className = '',
}) => {
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const toggleDictation = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      onNotify?.('info', 'متصفحك الحالي لا يدعم الإملاء الصوتي — جرّب متصفح Chrome أو Edge.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'ar-EG';
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const lastIdx = ev.results.length - 1;
        const transcript = ev.results[lastIdx]?.[0]?.transcript?.trim();
        if (transcript) {
          onTranscript(transcript);
          onNotify?.('success', 'تم تحويل كلامك إلى نص بنجاح!');
        }
      };
      rec.onerror = () => {
        setListening(false);
        onNotify?.('error', 'تعذر التقاط الصوت — تأكد من السماح باستخدام الميكروفون.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      onNotify?.('error', 'تعذر تشغيل الميكروفون حالياً.');
    }
  };

  return (
    <button
      type="button"
      onClick={toggleDictation}
      title={listening ? 'إيقاف الإملاء الصوتي' : 'إملاء الملاحظة بالصوت'}
      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
        listening
          ? 'bg-rose-600 text-white border-rose-700 animate-pulse'
          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]'
      } ${className}`}
    >
      {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#C89B3C]" />}
      {label && <span>{listening ? 'جاري الاستماع...' : label}</span>}
    </button>
  );
};
