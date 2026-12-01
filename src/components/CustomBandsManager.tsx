import React, { useState } from 'react';
import { CheckCircle2, FolderPlus, Layers, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { CustomPlatformBand, PlatformSettings } from '../types';
import { makeId } from '../services/platformService';

interface CustomBandsManagerProps {
  settings: PlatformSettings;
  onSaveSettings: (next: PlatformSettings) => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onOpenSmartAssistant?: (prompt?: string) => void;
  compact?: boolean;
}

const TARGET_AREA_LABELS: Record<CustomPlatformBand['targetArea'], string> = {
  general: 'عام بالمنصة',
  students: 'الطلاب والمتابعة',
  exams: 'الامتحانات والبنك',
  library: 'المكتبة والمحتوى',
};

export const CustomBandsManager: React.FC<CustomBandsManagerProps> = ({
  settings,
  onSaveSettings,
  notify,
  onOpenSmartAssistant,
  compact = false,
}) => {
  const bands = settings.customBands || [];
  const [creatingBand, setCreatingBand] = useState(false);
  const [newBandTitle, setNewBandTitle] = useState('');
  const [newBandArea, setNewBandArea] = useState<CustomPlatformBand['targetArea']>('general');
  const [newBandDesc, setNewBandDesc] = useState('');
  const [itemDrafts, setItemDrafts] = useState<Record<string, { label: string; value: string }>>({});
  const [saving, setSaving] = useState(false);

  const persistBands = async (nextBands: CustomPlatformBand[], successMsg: string) => {
    setSaving(true);
    try {
      await onSaveSettings({ ...settings, customBands: nextBands });
      notify('success', successMsg);
    } catch {
      notify('error', 'تعذر حفظ التعديلات على الأقسام المخصصة.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBand = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newBandTitle.trim();
    if (!title) return;
    if (bands.some((b) => b.title.trim().toLowerCase() === title.toLowerCase())) {
      notify('info', `القسم "${title}" موجود بالفعل.`);
      return;
    }
    const created: CustomPlatformBand = {
      id: makeId('band'),
      title,
      targetArea: newBandArea,
      description: newBandDesc.trim(),
      items: [],
      createdAt: new Date().toISOString(),
    };
    await persistBands([...bands, created], `تم إنشاء القسم المخصص "${title}".`);
    setNewBandTitle('');
    setNewBandDesc('');
    setCreatingBand(false);
  };

  const handleAddItem = async (bandId: string) => {
    const draft = itemDrafts[bandId];
    const label = draft?.label?.trim() || '';
    if (!label) return;
    const nextBands = bands.map((b) =>
      b.id === bandId
        ? {
            ...b,
            items: [
              ...b.items,
              {
                id: makeId('bitem'),
                label,
                value: draft?.value?.trim() || '',
                status: 'open' as const,
                createdAt: new Date().toISOString(),
              },
            ],
          }
        : b
    );
    await persistBands(nextBands, `تمت إضافة البند "${label}".`);
    setItemDrafts((prev) => ({ ...prev, [bandId]: { label: '', value: '' } }));
  };

  const handleToggleItemStatus = async (bandId: string, itemId: string) => {
    const nextBands = bands.map((b) =>
      b.id === bandId
        ? {
            ...b,
            items: b.items.map((it) =>
              it.id === itemId
                ? { ...it, status: it.status === 'done' ? ('open' as const) : ('done' as const) }
                : it
            ),
          }
        : b
    );
    await persistBands(nextBands, 'تم تحديث حالة البند.');
  };

  const handleDeleteItem = async (bandId: string, itemId: string) => {
    const nextBands = bands.map((b) =>
      b.id === bandId ? { ...b, items: b.items.filter((it) => it.id !== itemId) } : b
    );
    await persistBands(nextBands, 'تم حذف البند.');
  };

  const handleDeleteBand = async (bandId: string, title: string) => {
    const nextBands = bands.filter((b) => b.id !== bandId);
    await persistBands(nextBands, `تم حذف القسم "${title}".`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Layers className="w-4 h-4 text-[#C89B3C]" />
            <span>الأقسام والبنود المخصصة ({bands.length})</span>
          </h3>
          {!compact && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              أي قسم أو بند تطلبه من المساعد الذكي أو تضيفه هنا يُحفظ في إعدادات المنصة ويظهر مباشرة في لوحتك.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSmartAssistant && (
            <button
              type="button"
              onClick={() => onOpenSmartAssistant('أضف قسم جديد باسم: ')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 px-3 py-2 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] hover:bg-[#C89B3C]/10"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>إنشاء بالمساعد الذكي</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreatingBand((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3.5 py-2 text-xs font-bold"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>{creatingBand ? 'إلغاء' : '+ قسم أو بند مخصص'}</span>
          </button>
        </div>
      </div>

      {creatingBand && (
        <form
          onSubmit={(e) => void handleCreateBand(e)}
          className="rounded-xl border border-[#C89B3C]/50 bg-slate-50/80 dark:bg-slate-900/50 p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">اسم القسم الجديد *</label>
              <input
                type="text"
                required
                value={newBandTitle}
                onChange={(e) => setNewBandTitle(e.target.value)}
                placeholder="مثال: متابعة المذكرات والأوراق أو خطة المراجعة النهائية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">التصنيف المرتبط</label>
              <select
                value={newBandArea}
                onChange={(e) => setNewBandArea(e.target.value as CustomPlatformBand['targetArea'])}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="general">عام بالمنصة</option>
                <option value="students">الطلاب والمتابعة</option>
                <option value="exams">الامتحانات والبنك</option>
                <option value="library">المكتبة والمحتوى</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">وصف القسم (اختياري)</label>
            <input
              type="text"
              value={newBandDesc}
              onChange={(e) => setNewBandDesc(e.target.value)}
              placeholder="وصف مختصر لاستخدام هذا القسم..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreatingBand(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-1.5 font-bold disabled:opacity-50"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ القسم'}
            </button>
          </div>
        </form>
      )}

      {bands.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
          لا توجد أقسام مخصصة بعد. يمكنك إنشاء قسم أو بند هنا أو طلب ذلك مباشرة من المساعد الذكي (مثال: «أضف قسم جديد باسم متابعة المذكرات»).
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bands.map((band) => {
            const draft = itemDrafts[band.id] || { label: '', value: '' };
            return (
              <div
                key={band.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white truncate">
                      {band.title}
                    </h4>
                    <p className="text-[11px] text-[#C89B3C] font-semibold">
                      {TARGET_AREA_LABELS[band.targetArea] || 'عام بالمنصة'} · {band.items.length} بند
                    </p>
                    {band.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {band.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDeleteBand(band.id, band.title)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 shrink-0"
                    title="حذف القسم"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {band.items.length > 0 && (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {band.items.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] px-2.5 py-2 text-xs"
                      >
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleItemStatus(band.id, it.id)}
                          className="flex items-center gap-2 min-w-0 text-right flex-1"
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              it.status === 'done'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                          <span
                            className={`truncate font-semibold ${
                              it.status === 'done' ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {it.label}
                          </span>
                          {it.value && (
                            <span className="text-[11px] text-slate-500 truncate">({it.value})</span>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDeleteItem(band.id, it.id)}
                          className="text-slate-400 hover:text-red-500 shrink-0"
                          title="حذف البند"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-1.5 pt-1 text-xs">
                  <input
                    type="text"
                    value={draft.label}
                    onChange={(e) =>
                      setItemDrafts((prev) => ({
                        ...prev,
                        [band.id]: { label: e.target.value, value: draft.value },
                      }))
                    }
                    placeholder="أضف بنداً جديداً..."
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    value={draft.value}
                    onChange={(e) =>
                      setItemDrafts((prev) => ({
                        ...prev,
                        [band.id]: { label: draft.label, value: e.target.value },
                      }))
                    }
                    placeholder="قيمة/ملاحظة"
                    className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                  />
                  <button
                    type="button"
                    disabled={saving || !draft.label.trim()}
                    onClick={() => void handleAddItem(band.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-2.5 py-1.5 font-bold disabled:opacity-40 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
