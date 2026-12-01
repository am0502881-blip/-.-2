import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { Camera, CheckCircle2, Printer, QrCode, X } from 'lucide-react';
import type { Group, Student } from '../types';
import { BrandEmblem } from './TeacherBrand';

export const QRScannerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onDetectedCode: (rawValue: string) => void;
  title?: string;
}> = ({ open, onClose, onDetectedCode, title = 'ماسح كود الحضور السريع (QR)' }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [lastScanned, setLastScanned] = useState('');

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    const startCamera = async () => {
      setCameraError('');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const scanFrame = () => {
          if (stopped) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const img = ctx.getImageData(0, 0, w, h);
                const decoded = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
                if (decoded?.data) {
                  setLastScanned(decoded.data);
                  onDetectedCode(decoded.data);
                }
              }
            }
          }
          rafId = window.requestAnimationFrame(scanFrame);
        };
        rafId = window.requestAnimationFrame(scanFrame);
      } catch {
        setCameraError('تعذر تشغيل الكاميرا — يمكنك مسح الباركود بجهاز المسح أو كتابة كود الطالب يدوياً أدناه.');
      }
    };

    void startCamera();

    return () => {
      stopped = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onDetectedCode]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 no-print">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#C89B3C]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center">
          {cameraError ? (
            <div className="p-4 text-center text-xs text-slate-300 space-y-2">
              <Camera className="w-8 h-8 text-[#D4AF37] mx-auto" />
              <p>{cameraError}</p>
            </div>
          ) : (
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {lastScanned && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">آخر كود مقروء: {lastScanned}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualInput.trim()) return;
            onDetectedCode(manualInput.trim());
            setManualInput('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="أو أدخل كود الطالب (مثل STU-123456)"
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
            dir="ltr"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap"
          >
            تسجيل حضور
          </button>
        </form>
      </div>
    </div>
  );
};

export const StudentQRCardModal: React.FC<{
  student: Student | null;
  groups: Group[];
  onClose: () => void;
}> = ({ student, groups, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!student) return;
    QRCode.toDataURL(`MRABOO_STU:${student.id}`, {
      width: 240,
      margin: 1,
      color: { dark: '#0A192F', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [student]);

  if (!student) return null;
  const studentGroups = groups.filter((g) => student.groupIds.includes(g.id)).map((g) => g.name);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl border-2 border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex items-center justify-between no-print">
          <span className="text-xs font-bold text-slate-500">بطاقة الحضور الذكية (QR)</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 text-center space-y-3 bg-white text-slate-900">
          <div className="flex items-center justify-center gap-2">
            <BrandEmblem size="sm" />
            <span className="font-display font-bold text-sm text-[#0A192F]">𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</span>
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR ${student.fullName}`}
              className="w-44 h-44 mx-auto rounded-lg border border-slate-200 p-1.5 bg-white"
            />
          )}
          <div className="space-y-1">
            <p className="font-display font-bold text-base text-[#0A192F]">{student.fullName}</p>
            <p className="text-xs text-slate-600">
              {student.grade} · {student.system}
            </p>
            {studentGroups.length > 0 && (
              <p className="text-[11px] text-slate-500 truncate">{studentGroups.join(' ، ')}</p>
            )}
            <p className="font-mono text-xs font-bold text-[#8A661B] pt-1" dir="ltr">
              {student.studentCode || student.id}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] text-white py-2.5 text-xs font-bold no-print"
        >
          <Printer className="w-4 h-4 text-[#D4AF37]" />
          <span>طباعة البطاقة (PDF)</span>
        </button>
      </div>
    </div>
  );
};
