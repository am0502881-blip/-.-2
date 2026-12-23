import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export const TEACHER_PORTRAIT_URL = '/assets/aistudio/grok_1792313174968_bc0fbeb9.jpg';
export const TEACHER_SKETCH_PORTRAIT_URL = '/assets/aistudio/1767621585335_71c01794.jpg';
export const TEACHER_FULL_SKETCH_URL = '/assets/aistudio/grok_1792313838080_68d9f7f9.jpg';
export const ACADEMY_EMBLEM_URL = '/src/assets/images/academy_emblem_1794660389588.jpg';

export const TEACHER_GALLERY_PHOTOS = [
  {
    id: 'official',
    url: TEACHER_PORTRAIT_URL,
    label: 'الصورة الشخصية الرسمية',
    objectPosition: 'object-[50%_24%]',
  },
  {
    id: 'charcoal',
    url: TEACHER_SKETCH_PORTRAIT_URL,
    label: 'بورتريه فني للأستاذ',
    objectPosition: 'object-[50%_18%]',
  },
  {
    id: 'sketch',
    url: TEACHER_FULL_SKETCH_URL,
    label: 'رسمة فنية تذكارية',
    objectPosition: 'object-[50%_24%]',
  },
];

export const BrandEmblem: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const [imgError, setImgError] = useState(false);
  const dim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-16 h-16' : 'w-11 h-11';

  if (imgError) {
    return (
      <div
        className={`${dim} rounded-xl bg-[#0A192F] border border-[#C89B3C]/60 flex items-center justify-center text-[#D4AF37] font-display font-bold shrink-0`}
      >
        أ
      </div>
    );
  }

  return (
    <img
      src={ACADEMY_EMBLEM_URL}
      alt="شعار منصة الأستاذ أحمد أبو"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${dim} rounded-xl object-cover border border-[#C89B3C]/50 shrink-0`}
    />
  );
};

export const TeacherAvatar: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  variant?: 'photo' | 'sketch';
}> = ({ size = 'md', variant = 'photo' }) => {
  const [imgError, setImgError] = useState(false);
  const dim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-20 h-20' : 'w-12 h-12';
  const src = variant === 'sketch' ? TEACHER_SKETCH_PORTRAIT_URL : TEACHER_PORTRAIT_URL;
  const pos = variant === 'sketch' ? 'object-[50%_18%]' : 'object-[50%_24%]';

  if (imgError) {
    return (
      <div
        className={`${dim} rounded-full bg-[#0A192F] text-[#D4AF37] border border-[#C89B3C]/60 flex items-center justify-center font-display font-bold shrink-0`}
      >
        MA
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="الأستاذ أحمد أبو"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${dim} rounded-full object-cover ${pos} border-2 border-[#C89B3C]/80 shadow-md shrink-0`}
    />
  );
};

export const TeacherGalleryShowcase: React.FC<{ darkSurface?: boolean }> = ({
  darkSurface = false,
}) => {
  const [previewPhoto, setPreviewPhoto] = useState<(typeof TEACHER_GALLERY_PHOTOS)[number] | null>(
    null
  );

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        {TEACHER_GALLERY_PHOTOS.map((photo) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setPreviewPhoto(photo)}
            className={`group relative overflow-hidden rounded-xl border transition-transform duration-200 hover:-translate-y-0.5 text-right ${
              darkSurface
                ? 'border-[#C89B3C]/40 bg-white/5'
                : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900'
            }`}
          >
            <div className="aspect-[3/4] w-full overflow-hidden">
              <img
                src={photo.url}
                alt={photo.label}
                className={`w-full h-full object-cover ${photo.objectPosition} transition-transform duration-300 group-hover:scale-105`}
              />
            </div>
            <div className="px-2.5 py-2 bg-gradient-to-t from-[#0A192F]/90 via-[#0A192F]/70 to-transparent absolute inset-x-0 bottom-0">
              <p className="text-[11px] font-semibold text-white truncate">{photo.label}</p>
            </div>
          </button>
        ))}
      </div>

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 no-print"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative max-w-md w-full rounded-2xl overflow-hidden border-2 border-[#C89B3C] bg-[#0A192F] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="absolute top-3 left-3 z-10 p-2 rounded-full bg-slate-950/70 text-white hover:bg-slate-900"
              aria-label="إغلاق المعاينة"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.label}
              className="w-full max-h-[75vh] object-contain bg-[#071120]"
            />
            <div className="p-3.5 text-center border-t border-white/10">
              <p className="text-sm font-display font-bold text-[#D4AF37]">𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</p>
              <p className="text-xs text-slate-300 mt-0.5">{previewPhoto.label}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:right-auto md:w-96 z-50 flex flex-col gap-2 no-print">
      {toasts.map((t) => {
        const colors =
          t.type === 'success'
            ? 'bg-emerald-950/95 border-emerald-700 text-emerald-50'
            : t.type === 'error'
            ? 'bg-red-950/95 border-red-700 text-red-50'
            : 'bg-[#0A192F]/95 border-[#C89B3C] text-slate-50';
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertTriangle : Info;
        return (
          <div
            key={t.id}
            role="status"
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg backdrop-blur-md max-w-full overflow-hidden ${colors}`}
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm leading-relaxed flex-1 min-w-0 break-words [overflow-wrap:anywhere] max-h-[38vh] overflow-y-auto">
              {t.text}
            </p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="p-1 rounded-md opacity-75 hover:opacity-100 shrink-0"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel = 'تأكيد', danger = false, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              danger
                ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {message}
            </p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[40px]"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold text-white transition-colors min-h-[40px] ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0A192F] hover:bg-[#102A43]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
