import React, { useRef, useState } from 'react';
import { Mic, Square, Trash2, Volume2 } from 'lucide-react';

interface PageAudioNoteRecorderProps {
  audioDataUrl?: string;
  onSaveAudio: (dataUrl: string | undefined) => void;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const PageAudioNoteRecorder: React.FC<PageAudioNoteRecorderProps> = ({
  audioDataUrl,
  onSaveAudio,
  notify,
}) => {
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify?.('info', 'متصفحك الحالي لا يدعم تسجيل الصوت المباشر.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size > 180 * 1024) {
          notify?.('error', 'التسجيل أكبر من الحد المسموح للحفظ السحابي — اجعل المقطع أقصر (15-25 ثانية).');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            onSaveAudio(reader.result);
            notify?.('success', 'تم ربط شرحك الصوتي بهذه الصفحة! اضغط «نشر» ليسمعه الطلاب.');
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      notify?.('info', 'جاري التسجيل... (يتوقف تلقائياً بعد 30 ثانية لضمان سرعة التحميل).');
      timerRef.current = window.setTimeout(() => stopRecording(), 30000);
    } catch {
      notify?.('error', 'تعذر تشغيل الميكروفون — تأكد من السماح بالصوت.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/15 px-3 py-2 text-xs">
      <Volume2 className="w-4 h-4 text-[#C89B3C] shrink-0" />
      <span className="font-bold text-[#0A192F] dark:text-[#FDE68A] whitespace-nowrap">
        صوت الأستاذ فوق الصفحة:
      </span>
      {recording ? (
        <button
          type="button"
          onClick={stopRecording}
          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-3 py-1 font-black animate-pulse whitespace-nowrap"
        >
          <Square className="w-3 h-3" />
          <span>إيقاف وحفظ التسجيل</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void startRecording()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1 font-black whitespace-nowrap"
        >
          <Mic className="w-3.5 h-3.5" />
          <span>{audioDataUrl ? 'إعادة التسجيل (30 ث)' : 'تسجيل شرح صوتي (30 ث)'}</span>
        </button>
      )}
      {audioDataUrl && !recording && (
        <>
          <audio controls src={audioDataUrl} className="h-8 max-w-[200px]" />
          <button
            type="button"
            onClick={() => {
              onSaveAudio(undefined);
              notify?.('info', 'تم حذف التسجيل الصوتي من هذه الصفحة.');
            }}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            title="حذف الصوت"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );
};
