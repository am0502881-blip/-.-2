import React, { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Download, GitBranch, Loader2, Printer, Table2, X } from 'lucide-react';
import type { LibraryItem } from '../types';

interface VisualMindMapModalProps {
  open: boolean;
  onClose: () => void;
  libraryItems?: LibraryItem[];
  teacherName?: string;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const VisualMindMapModal: React.FC<VisualMindMapModalProps> = ({
  open,
  onClose,
  libraryItems = [],
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  notify,
}) => {
  const [mode, setMode] = useState<'compare' | 'mindmap'>('compare');
  const [mainTitle, setMainTitle] = useState('مقارنة مركّزة بين المفهوم الأول والثاني');
  const [leftTitle, setLeftTitle] = useState('البند الأول');
  const [rightTitle, setRightTitle] = useState('البند الثاني');
  const [leftItems, setLeftItems] = useState('التعريف الأساسي\nأهم الخصائص\nأمثلة تطبيقية');
  const [rightItems, setRightItems] = useState('التعريف الأساسي\nأهم الخصائص\nأمثلة تطبيقية');
  const [exporting, setExporting] = useState(false);
  const boardRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const leftList = leftItems.split('\n').map((s) => s.trim()).filter(Boolean);
  const rightList = rightItems.split('\n').map((s) => s.trim()).filter(Boolean);

  const loadFromLibrary = (itemId: string) => {
    const it = libraryItems.find((x) => x.id === itemId);
    if (!it) return;
    setMainTitle(it.title);
    const sentences = (it.extractedText || '')
      .split(/[\n.!؟]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 10 && s.length <= 120)
      .slice(0, 8);
    const mid = Math.ceil(sentences.length / 2);
    setLeftTitle('النقاط الأساسية');
    setRightTitle('نتائج وتطبيقات مهمة');
    setLeftItems(sentences.slice(0, mid).join('\n') || 'أضف النقاط هنا...');
    setRightItems(sentences.slice(mid).join('\n') || 'أضف النقاط هنا...');
    notify?.('info', `تم سحب عناصر «${it.title}» تلقائياً داخل اللوحة!`);
  };

  const handleDownloadPng = async () => {
    if (!boardRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(boardRef.current, { pixelRatio: 2, cacheBust: true, backgroundColor: '#ffffff' });
      const a = document.createElement('a');
      a.download = `${mode === 'compare' ? 'جدول_مقارنة' : 'خريطة_ذهنية'}.png`;
      a.href = dataUrl;
      a.click();
      notify?.('success', 'تم تنزيل اللوحة المصوّرة PNG بنجاح!');
    } catch {
      notify?.('error', 'تعذر تنزيل الصورة الآن.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-4"
      >
        <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            {mode === 'compare' ? <Table2 className="w-5 h-5 text-[#D4AF37]" /> : <GitBranch className="w-5 h-5 text-[#D4AF37]" />}
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                مولّد جداول المقارنات والخرائط الذهنية المصوّرة
              </h3>
              <p className="text-[11px] text-slate-300">حوّل أي درسين أو مذكرة من المكتبة إلى لوحة مقارنة أو خريطة ذهنية قابلة للتنزيل PNG والطباعة</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold whitespace-nowrap"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>تنزيل PNG</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3 py-1.5 text-xs font-black whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs no-print">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setMode('compare')}
                className={`flex-1 rounded-xl border py-2 font-bold ${
                  mode === 'compare' ? 'bg-[#0A192F] text-[#FDE68A] border-[#C89B3C]' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                جدول مقارنة
              </button>
              <button
                type="button"
                onClick={() => setMode('mindmap')}
                className={`flex-1 rounded-xl border py-2 font-bold ${
                  mode === 'mindmap' ? 'bg-[#0A192F] text-[#FDE68A] border-[#C89B3C]' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                خريطة ذهنية
              </button>
            </div>
            <input
              type="text"
              value={mainTitle}
              onChange={(e) => setMainTitle(e.target.value)}
              placeholder="العنوان الرئيسي"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
            />
            <select
              defaultValue=""
              onChange={(e) => loadFromLibrary(e.target.value)}
              className="md:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
            >
              <option value="">-- سحب تلقائي من مذكرة في المكتبة (اختياري) --</option>
              {libraryItems.slice(0, 30).map((it) => (
                <option key={it.id} value={it.id}>{it.title}</option>
              ))}
            </select>
            <input
              type="text"
              value={leftTitle}
              onChange={(e) => setLeftTitle(e.target.value)}
              placeholder="عنوان العمود/الفرع الأول"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
            />
            <textarea
              rows={3}
              value={leftItems}
              onChange={(e) => setLeftItems(e.target.value)}
              placeholder="كل نقطة في سطر..."
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="text"
              value={rightTitle}
              onChange={(e) => setRightTitle(e.target.value)}
              placeholder="عنوان العمود/الفرع الثاني"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
            />
            <textarea
              rows={3}
              value={rightItems}
              onChange={(e) => setRightItems(e.target.value)}
              placeholder="كل نقطة في سطر..."
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </div>

          {/* Printable / Exportable Visual Board */}
          <div
            ref={boardRef}
            dir="rtl"
            className="rounded-2xl border-2 border-[#0A192F] bg-white text-slate-900 p-6 space-y-5 shadow-md"
          >
            <div className="text-center border-b-2 border-[#C89B3C] pb-3">
              <div className="text-[11px] font-bold text-[#C89B3C]">{teacherName}</div>
              <h2 className="text-xl font-black text-[#0A192F] mt-0.5">{mainTitle}</h2>
            </div>

            {mode === 'compare' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border-2 border-[#0A192F] overflow-hidden">
                  <div className="bg-[#0A192F] text-[#FDE68A] px-4 py-2.5 font-black text-sm text-center">
                    {leftTitle}
                  </div>
                  <ul className="p-4 space-y-2 text-xs font-bold text-slate-800">
                    {leftList.map((item, i) => (
                      <li key={i} className="pb-2 border-b border-slate-100 last:border-0">
                        {i + 1}. {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border-2 border-[#C89B3C] overflow-hidden">
                  <div className="bg-[#C89B3C] text-[#0A192F] px-4 py-2.5 font-black text-sm text-center">
                    {rightTitle}
                  </div>
                  <ul className="p-4 space-y-2 text-xs font-bold text-slate-800">
                    {rightList.map((item, i) => (
                      <li key={i} className="pb-2 border-b border-slate-100 last:border-0">
                        {i + 1}. {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                <div className="space-y-2">
                  <div className="text-center font-black text-xs text-[#0A192F] bg-[#C89B3C]/20 border border-[#C89B3C] rounded-lg py-1.5">
                    {leftTitle}
                  </div>
                  {leftList.map((item, i) => (
                    <div key={i} className="rounded-xl border border-[#0A192F]/30 bg-slate-50 p-2.5 text-xs font-bold text-slate-800">
                      {item}
                    </div>
                  ))}
                </div>
                <div className="flex justify-center">
                  <div className="w-44 h-44 rounded-full bg-[#0A192F] border-4 border-[#D4AF37] text-[#FDE68A] flex items-center justify-center p-4 text-center font-black text-sm shadow-lg leading-snug">
                    {mainTitle}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-center font-black text-xs text-white bg-[#0A192F] rounded-lg py-1.5">
                    {rightTitle}
                  </div>
                  {rightList.map((item, i) => (
                    <div key={i} className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 p-2.5 text-xs font-bold text-slate-800">
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
