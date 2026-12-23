import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Layers,
  Palette,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_CATALOG_OUTPUT_TYPES,
  CATALOG_OUTPUT_TYPE_LABELS,
  type CatalogEngineTarget,
  type CatalogOutputType,
  type DesignCatalogTemplate,
  type DesignVisualRules,
} from '../types/designCatalog';
import { CURRICULUM_EDUCATION_SYSTEMS, CURRICULUM_STAGES_TREE, CURRICULUM_SUBJECTS_CATALOG } from '../types/curriculum';
import { DEFAULT_PAPER_DESIGN, type PaperDesignConfig } from '../types';
import type { PosterLaunchPrefill, PosterMode, PosterThemeId } from '../types/poster';
import { selectTemplateForTask } from '../services/designCatalogEngine';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import {
  deleteDesignCatalogTemplateById,
  duplicateDesignCatalogTemplate,
  makeId,
  restoreDesignCatalogTemplateVersion,
  saveDesignCatalogTemplate,
} from '../services/platformService';

async function compressReferenceImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      el.src = objectUrl;
    });
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تجهيز مساحة ضغط الصورة.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.78;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 210_000 && quality > 0.35) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface DesignCatalogViewProps {
  templates: DesignCatalogTemplate[];
  isOwner: boolean;
  readOnlyDemo?: boolean;
  onUpdateCatalog: (nextCatalog: DesignCatalogTemplate[]) => void;
  onRefresh: () => Promise<void> | void;
  onLaunchPosterWithTemplate: (prefill: PosterLaunchPrefill) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const ENGINE_TARGET_LABELS: Record<CatalogEngineTarget, string> = {
  poster_blueprint: 'محرك البوسترات والإنفوجرافيك',
  paper_docx: 'محرك ورق الامتحانات وWord A4',
  mind_map: 'محرك الخرائط الذهنية الهرمية',
  structured_card: 'محرك البطاقات والتقارير المنظمة',
};

const HEADER_STYLE_LABELS: Record<DesignVisualRules['headerStyle'], string> = {
  royal_ribbon: 'شريط ملكي متوج',
  classic_box: 'صندوق رسمي كلاسيكي',
  azhar_arch: 'قوس تراثي أزهري',
  modern_split: 'رأس منقسم حديث',
  card_grid: 'شبكة بطاقات عصرية',
};

const POSTER_THEME_OPTIONS: Array<{ id: PosterThemeId; label: string }> = [
  { id: 'royal_navy_gold', label: 'الكحلي والذهبي الفاخر' },
  { id: 'sky_crimson_gold', label: 'السماوي والقرمزي والذهبي' },
  { id: 'emerald_azhar', label: 'الأخضر الزمردي (الأزهري)' },
  { id: 'purple_pedagogy', label: 'البنفسجي التربوي' },
];

const POSTER_MODE_OPTIONS: Array<{ id: PosterMode; label: string }> = [
  { id: 'auto', label: 'تلقائي حسب المحتوى' },
  { id: 'cover', label: 'غلاف مراجعة ليلة الامتحان' },
  { id: 'infographic_split', label: 'إنفوجرافيك مقسّم عمودياً' },
  { id: 'lesson_cards', label: 'بطاقات دروس ملخصة' },
  { id: 'exam_sheet', label: 'ورقة امتحان مصوّرة' },
  { id: 'final_revision', label: 'مراجعة نهائية متكاملة' },
];

export const DesignCatalogView: React.FC<DesignCatalogViewProps> = ({
  templates,
  isOwner,
  readOnlyDemo,
  onUpdateCatalog,
  onRefresh,
  onLaunchPosterWithTemplate,
  notify,
}) => {
  const [filterType, setFilterType] = useState<CatalogOutputType | 'all'>('all');
  const [searchText, setSearchText] = useState('');

  // Live Rule-Based Selection Engine Tester
  const [testOutputType, setTestOutputType] = useState<CatalogOutputType>('exam');
  const [testSystem, setTestSystem] = useState<string>('التعليم الأزهري');
  const [testStage, setTestStage] = useState<string>('المرحلة الإعدادية');
  const [testGrade, setTestGrade] = useState<string>('');
  const [testSubject, setTestSubject] = useState<string>('الدراسات الاجتماعية');

  // Create/Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<DesignCatalogTemplate | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftOutputType, setDraftOutputType] = useState<CatalogOutputType>('infographic');
  const [draftEngineTarget, setDraftEngineTarget] = useState<CatalogEngineTarget>('poster_blueprint');
  const [draftPosterMode, setDraftPosterMode] = useState<PosterMode>('infographic_split');
  const [draftThemeId, setDraftThemeId] = useState<PosterThemeId>('royal_navy_gold');
  const [draftPaperDesign, setDraftPaperDesign] = useState<PaperDesignConfig>(DEFAULT_PAPER_DESIGN);
  const [draftStages, setDraftStages] = useState<string[]>([]);
  const [draftSystems, setDraftSystems] = useState<string[]>([]);
  const [draftGrades, setDraftGrades] = useState<string[]>([]);
  const [draftSubjectsText, setDraftSubjectsText] = useState('');
  const [draftPriorityWeight, setDraftPriorityWeight] = useState<number>(50);
  const [draftReferenceImageDataUrl, setDraftReferenceImageDataUrl] = useState<string>('');
  const [draftReferenceLayoutNotes, setDraftReferenceLayoutNotes] = useState<string>('');
  const [draftExtractedStyleTokens, setDraftExtractedStyleTokens] = useState<Record<string, unknown> | undefined>(undefined);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [draftPromptInstructions, setDraftPromptInstructions] = useState('');
  const [draftVisualRules, setDraftVisualRules] = useState<DesignVisualRules>({
    primaryHex: '#0A192F',
    accentHex: '#C89B3C',
    surfaceHex: '#FFFDF7',
    headerStyle: 'royal_ribbon',
    typographyScale: 'standard',
    includeVisualIcons: true,
    includeAnswerSection: true,
    footerBranding: 'MR. Ahmed Aboo · المنصة التعليمية الذكية',
  });
  const [draftDefaultForType, setDraftDefaultForType] = useState(false);
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  // Version History Drawer
  const [historyTemplate, setHistoryTemplate] = useState<DesignCatalogTemplate | null>(null);

  const engineMatch = useMemo(() => {
    return selectTemplateForTask(templates, {
      outputType: testOutputType,
      system: testSystem,
      stage: testStage,
      grade: testGrade || undefined,
      subject: testSubject,
    });
  }, [templates, testOutputType, testSystem, testStage, testGrade, testSubject]);

  const filteredTemplates = useMemo(() => {
    return templates
      .filter((t) => (filterType === 'all' ? true : t.outputType === filterType))
      .filter((t) => {
        if (!searchText.trim()) return true;
        const q = searchText.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          CATALOG_OUTPUT_TYPE_LABELS[t.outputType].toLowerCase().includes(q)
        );
      });
  }, [templates, filterType, searchText]);

  const openEditorForNew = () => {
    setEditingTemplate(null);
    setDraftName('');
    setDraftDesc('');
    setDraftOutputType('infographic');
    setDraftEngineTarget('poster_blueprint');
    setDraftPosterMode('infographic_split');
    setDraftThemeId('royal_navy_gold');
    setDraftPaperDesign(DEFAULT_PAPER_DESIGN);
    setDraftStages([]);
    setDraftSystems([]);
    setDraftGrades([]);
    setDraftSubjectsText('');
    setDraftPriorityWeight(50);
    setDraftReferenceImageDataUrl('');
    setDraftReferenceLayoutNotes('');
    setDraftExtractedStyleTokens(undefined);
    setDraftPromptInstructions(
      'نظّم المحتوى في عناوين بارزة ونقاط مركزة وجداول مقارنة مع الحفاظ على التدرج البصري والخطوط الواضحة.'
    );
    setDraftVisualRules({
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#FFFDF7',
      headerStyle: 'royal_ribbon',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: 'MR. Ahmed Aboo',
    });
    setDraftDefaultForType(false);
    setDraftEnabled(true);
    setEditorOpen(true);
  };

  const openEditorForExisting = (tpl: DesignCatalogTemplate) => {
    setEditingTemplate(tpl);
    setDraftName(tpl.name);
    setDraftDesc(tpl.description);
    setDraftOutputType(tpl.outputType);
    setDraftEngineTarget(tpl.engineTarget);
    setDraftPosterMode(tpl.posterMode || 'infographic_split');
    setDraftThemeId(tpl.themeId || 'royal_navy_gold');
    setDraftPaperDesign(tpl.paperDesign || DEFAULT_PAPER_DESIGN);
    setDraftStages(tpl.applicableStages || []);
    setDraftSystems(tpl.applicableSystems || []);
    setDraftGrades(tpl.applicableGrades || []);
    setDraftSubjectsText((tpl.applicableSubjects || []).join('، '));
    setDraftPriorityWeight(typeof tpl.priorityWeight === 'number' ? tpl.priorityWeight : 50);
    setDraftReferenceImageDataUrl(tpl.referenceImageDataUrl || '');
    setDraftReferenceLayoutNotes(tpl.referenceLayoutNotes || '');
    setDraftExtractedStyleTokens(tpl.extractedStyleTokens);
    setDraftPromptInstructions(tpl.promptInstructions);
    setDraftVisualRules(tpl.visualRules);
    setDraftDefaultForType(tpl.isDefaultForType);
    setDraftEnabled(tpl.enabled);
    setEditorOpen(true);
  };

  const handleUploadReferenceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('error', 'يرجى اختيار ملف صورة صالح (PNG / JPG / WEBP).');
      return;
    }
    try {
      const compressed = await compressReferenceImageFile(file);
      setDraftReferenceImageDataUrl(compressed);
      notify('success', 'تم رفع وضغط الصورة المرجعية بنجاح. يمكنك الآن الضغط على استخراج التنسيق بالذكاء.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر معالجة صورة القالب.');
    }
  };

  const handleAnalyzeReferenceImageWithAi = async () => {
    if (!draftReferenceImageDataUrl) {
      notify('info', 'ارفع صورة تصميم مرجعي أولاً لتحليل ألوانها وتنسيقها.');
      return;
    }
    if (readOnlyDemo) {
      notify('info', 'تحليل الصور بالذكاء الاصطناعي متاح في حساب المعلم المتصل.');
      return;
    }
    setAnalyzingImage(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/design-catalog/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          imageDataUrl: draftReferenceImageDataUrl,
          templateName: draftName.trim() || 'قالب تصميم مرجعي',
        }),
      });
      const data = await safeParseJsonResponse<{
        ok?: boolean;
        error?: string;
        tokens?: {
          primaryHex: string;
          accentHex: string;
          surfaceHex: string;
          headerStyle: DesignVisualRules['headerStyle'];
          typographyScale: DesignVisualRules['typographyScale'];
          referenceLayoutNotes: string;
          promptInstructions: string;
          extractedStyleTokens?: Record<string, unknown>;
        };
      }>(resp);
      if (!resp.ok || !data.tokens) {
        throw new Error(data.error || 'تعذر استخراج خصائص التصميم من الصورة.');
      }
      const tk = data.tokens;
      setDraftVisualRules((prev) => ({
        ...prev,
        primaryHex: tk.primaryHex || prev.primaryHex,
        accentHex: tk.accentHex || prev.accentHex,
        surfaceHex: tk.surfaceHex || prev.surfaceHex,
        headerStyle: tk.headerStyle || prev.headerStyle,
        typographyScale: tk.typographyScale || prev.typographyScale,
      }));
      if (tk.referenceLayoutNotes) setDraftReferenceLayoutNotes(tk.referenceLayoutNotes);
      if (tk.promptInstructions) setDraftPromptInstructions(tk.promptInstructions);
      if (tk.extractedStyleTokens) setDraftExtractedStyleTokens(tk.extractedStyleTokens);
      notify('success', 'تم استخراج الألوان والتخطيط العربي النظيف من الصورة المرجعية وتطبيقه على القالب.');
    } catch (err) {
      notify('error', formatUserError(err, 'فشل تحليل الصورة المرجعية.'));
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!draftName.trim()) {
      notify('error', 'يرجى إدخال اسم القالب.');
      return;
    }
    if (readOnlyDemo) {
      notify('info', 'في وضع العرض التجريبي لا يمكن تعديل قوالب الكتالوج.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const subjectsArr = draftSubjectsText
        .split(/[،,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: DesignCatalogTemplate = {
        id: editingTemplate?.id || makeId('cat'),
        name: draftName.trim(),
        description: draftDesc.trim() || `قالب مخصص لـ ${CATALOG_OUTPUT_TYPE_LABELS[draftOutputType]}`,
        outputType: draftOutputType,
        engineTarget: draftEngineTarget,
        posterMode: draftPosterMode,
        themeId: draftThemeId,
        paperDesign: draftPaperDesign,
        applicableStages: draftStages,
        applicableSystems: draftSystems,
        applicableGrades: draftGrades,
        applicableSubjects: subjectsArr,
        priorityWeight: Math.min(100, Math.max(0, Number(draftPriorityWeight) || 50)),
        ...(draftReferenceImageDataUrl ? { referenceImageDataUrl: draftReferenceImageDataUrl } : {}),
        ...(draftReferenceLayoutNotes.trim() ? { referenceLayoutNotes: draftReferenceLayoutNotes.trim() } : {}),
        ...(draftExtractedStyleTokens ? { extractedStyleTokens: draftExtractedStyleTokens } : {}),
        promptInstructions: draftPromptInstructions.trim(),
        visualRules: draftVisualRules,
        enabled: draftEnabled,
        isDefaultForType: draftDefaultForType,
        isSystemPreset: editingTemplate?.isSystemPreset || false,
        versionNumber: editingTemplate?.versionNumber || 1,
        versionHistory: editingTemplate?.versionHistory || [],
        createdByUid: editingTemplate?.createdByUid,
        createdAt: editingTemplate?.createdAt || now,
        updatedAt: now,
      };

      const nextCatalog = await saveDesignCatalogTemplate(payload, templates, {
        isNew: !editingTemplate,
        changeSummary: editingTemplate ? 'تعديل قواعد وتصميم القالب من الكتالوج' : 'إنشاء قالب جديد',
      });
      onUpdateCatalog(nextCatalog);
      await onRefresh();
      setEditorOpen(false);
      notify('success', `تم حفظ القالب "${payload.name}" (المخرجات القديمة المحفوظة محفوظة كما هي دون تغيير).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حفظ القالب.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (tpl: DesignCatalogTemplate) => {
    if (readOnlyDemo) return;
    try {
      const updated = await saveDesignCatalogTemplate(
        { ...tpl, enabled: !tpl.enabled },
        templates,
        { changeSummary: !tpl.enabled ? 'تفعيل القالب' : 'تعطيل القالب' }
      );
      onUpdateCatalog(updated);
      notify('info', !tpl.enabled ? `تم تفعيل "${tpl.name}".` : `تم تعطيل "${tpl.name}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تغيير الحالة.');
    }
  };

  const handleSetDefault = async (tpl: DesignCatalogTemplate) => {
    if (readOnlyDemo) return;
    try {
      const updated = await saveDesignCatalogTemplate(
        { ...tpl, isDefaultForType: true, enabled: true },
        templates,
        { changeSummary: `تعيين كافتراضي لنوع ${CATALOG_OUTPUT_TYPE_LABELS[tpl.outputType]}` }
      );
      onUpdateCatalog(updated);
      notify('success', `أصبح "${tpl.name}" القالب الافتراضي لـ ${CATALOG_OUTPUT_TYPE_LABELS[tpl.outputType]}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تعيين الافتراضي.');
    }
  };

  const handleDuplicate = async (tpl: DesignCatalogTemplate) => {
    if (readOnlyDemo) return;
    try {
      const updated = await duplicateDesignCatalogTemplate(tpl, templates);
      onUpdateCatalog(updated);
      notify('success', `تم نسخ القالب "${tpl.name}" بنجاح للتعديل الحر.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر نسخ القالب.');
    }
  };

  const handleRestoreTemplateVer = async (tpl: DesignCatalogTemplate, versionNumber: number) => {
    if (readOnlyDemo) return;
    try {
      const updated = await restoreDesignCatalogTemplateVersion(tpl, versionNumber, templates);
      onUpdateCatalog(updated);
      const refreshed = updated.find((x) => x.id === tpl.id) || null;
      setHistoryTemplate(refreshed);
      notify('success', `تمت استعادة الإصدار v${versionNumber} للقالب "${tpl.name}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر استعادة الإصدار.');
    }
  };

  const handleDeleteTemplate = async (tpl: DesignCatalogTemplate) => {
    if (readOnlyDemo) return;
    if (!isOwner) {
      notify('error', 'حذف قوالب الكتالوج متاح للمالك فقط.');
      return;
    }
    try {
      await deleteDesignCatalogTemplateById(tpl.id, tpl.name);
      onUpdateCatalog(templates.filter((t) => t.id !== tpl.id));
      notify('success', `تم حذف القالب "${tpl.name}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حذف القالب.');
    }
  };

  return (
    <div className="space-y-5 max-w-full overflow-x-clip">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-l from-[#0A192F] via-[#13294B] to-[#0A192F] text-white p-5 sm:p-6 border border-[#C89B3C]/40 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D4AF37]">
              <Palette className="w-4 h-4" />
              <span>محرك التوليد البصري وتنسيق الورق المعتمد</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold">
              الكتالوج الذكي للتصميم والإنفوجرافيك
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              كتالوج موحد يضم القوالب المدمجة والمخصصة لجميع المخرجات ({ALL_CATALOG_OUTPUT_TYPES.length} نوعاً) مع دعم رفع صور قوالب التصميم واستخراج تنسيقها بالذكاء الاصطناعي واختيار القالب الأنسب تلقائياً حسب النوع والنظام والمرحلة والصف والمادة.
            </p>
          </div>

          <button
            type="button"
            onClick={openEditorForNew}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] text-[#0A192F] px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة قالب تصميم جديد</span>
          </button>
        </div>
      </div>

      {/* Live Rule-Based Selection Engine Preview */}
      <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#C89B3C]" />
            <span>محرك اختيار التصميم الذكي (معاينة فورية لآلية الترشيح)</span>
          </h2>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>تعديل القالب ينشئ إصداراً جديداً ولا يغيّر المخرجات المحفوظة سابقاً</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
          <select
            value={testOutputType}
            onChange={(e) => setTestOutputType(e.target.value as CatalogOutputType)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
          >
            {ALL_CATALOG_OUTPUT_TYPES.map((ot) => (
              <option key={ot} value={ot}>
                المخرج: {CATALOG_OUTPUT_TYPE_LABELS[ot]}
              </option>
            ))}
          </select>

          <select
            value={testSystem}
            onChange={(e) => setTestSystem(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          >
            {CURRICULUM_EDUCATION_SYSTEMS.map((sys) => (
              <option key={sys} value={sys}>
                {sys}
              </option>
            ))}
          </select>

          <select
            value={testStage}
            onChange={(e) => {
              setTestStage(e.target.value);
              setTestGrade('');
            }}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          >
            {CURRICULUM_STAGES_TREE.map((s) => (
              <option key={s.stage} value={s.stage}>
                {s.stage}
              </option>
            ))}
          </select>

          <select
            value={testGrade}
            onChange={(e) => setTestGrade(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="">كل صفوف المرحلة</option>
            {(CURRICULUM_STAGES_TREE.find((s) => s.stage === testStage)?.grades || []).map((gr) => (
              <option key={gr} value={gr}>
                {gr}
              </option>
            ))}
          </select>

          <select
            value={testSubject}
            onChange={(e) => setTestSubject(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          >
            {CURRICULUM_SUBJECTS_CATALOG.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl border-2 shrink-0 flex items-center justify-center font-bold text-white shadow-sm"
              style={{
                backgroundColor: engineMatch.template.visualRules.primaryHex,
                borderColor: engineMatch.template.visualRules.accentHex,
              }}
            >
              v{engineMatch.template.versionNumber}
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">
                القالب المرشّح: {engineMatch.template.name}
              </p>
              <p className="text-[11px] text-slate-500">
                سبب الاختيار: {engineMatch.matchReason} · المحرك: {ENGINE_TARGET_LABELS[engineMatch.template.engineTarget]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onLaunchPosterWithTemplate({
                title: `تجربة قالب: ${engineMatch.template.name}`,
                rawText: '',
                mode: engineMatch.template.posterMode || 'auto',
                themeId: engineMatch.template.themeId,
                stage: testStage,
                system: testSystem,
                subject: testSubject,
                designTemplateId: engineMatch.template.id,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 font-bold"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>تجربة القالب في الاستوديو</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills (All 13 Output Types) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-xl border font-bold ${
              filterType === 'all'
                ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30]'
            }`}
          >
            الكل ({templates.length})
          </button>
          {ALL_CATALOG_OUTPUT_TYPES.map((ot) => {
            const count = templates.filter((t) => t.outputType === ot).length;
            return (
              <button
                key={ot}
                type="button"
                onClick={() => setFilterType(ot)}
                className={`px-2.5 py-1.5 rounded-xl border font-semibold ${
                  filterType === ot
                    ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-slate-600 dark:text-slate-300'
                }`}
              >
                {CATALOG_OUTPUT_TYPE_LABELS[ot]} ({count})
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="بحث في قوالب الكتالوج..."
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-1.5 text-xs min-w-[210px]"
        />
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredTemplates.map((tpl) => (
          <div
            key={tpl.id}
            className={`rounded-2xl border bg-white dark:bg-[#0D1B30] p-4 flex flex-col justify-between gap-3 shadow-sm transition-all ${
              tpl.enabled
                ? 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]'
                : 'border-dashed border-slate-300 dark:border-slate-700 opacity-65'
            }`}
          >
            <div className="space-y-2.5">
              {/* Visual Color Strip Header */}
              <div
                className="h-3 w-full rounded-full flex overflow-hidden border border-black/10"
                title="لوحة ألوان القالب"
              >
                <div className="flex-1" style={{ backgroundColor: tpl.visualRules.primaryHex }} />
                <div className="w-1/4" style={{ backgroundColor: tpl.visualRules.accentHex }} />
                <div className="w-1/4" style={{ backgroundColor: tpl.visualRules.surfaceHex }} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="px-2 py-0.5 rounded-md bg-[#0A192F] text-[#D4AF37] font-bold">
                    {CATALOG_OUTPUT_TYPE_LABELS[tpl.outputType]}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-bold tabular-nums">
                    v{tpl.versionNumber}
                  </span>
                  {tpl.isDefaultForType && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold flex items-center gap-0.5">
                      <Star className="w-3 h-3 fill-current" />
                      <span>افتراضي</span>
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400">
                  {tpl.isSystemPreset ? 'قالب أصلي محفوظ' : 'قالب مخصص'}
                </span>
              </div>

              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white leading-snug">
                {tpl.name}
              </h3>

              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {tpl.description}
              </p>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-2.5 text-[11px] space-y-1 text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold">المحرك: </span>
                    {ENGINE_TARGET_LABELS[tpl.engineTarget]}
                  </div>
                  {typeof tpl.priorityWeight === 'number' && (
                    <span className="font-bold text-[10px] text-[#8A661B] dark:text-[#D4AF37] tabular-nums">
                      أولوية: {tpl.priorityWeight}
                    </span>
                  )}
                </div>
                <div>
                  <span className="font-semibold">الرأس والتنسيق: </span>
                  {HEADER_STYLE_LABELS[tpl.visualRules.headerStyle]}
                </div>
                {(tpl.applicableSystems.length > 0 ||
                  tpl.applicableStages.length > 0 ||
                  (tpl.applicableGrades && tpl.applicableGrades.length > 0) ||
                  tpl.applicableSubjects.length > 0) && (
                  <div className="text-[#0A192F] dark:text-[#D4AF37] font-semibold">
                    مخصص لـ:{' '}
                    {[
                      ...tpl.applicableSystems,
                      ...tpl.applicableStages,
                      ...(tpl.applicableGrades || []),
                      ...tpl.applicableSubjects,
                    ].join(' · ')}
                  </div>
                )}
                {tpl.referenceImageDataUrl && (
                  <div className="pt-1 flex items-center gap-2">
                    <img
                      src={tpl.referenceImageDataUrl}
                      alt={tpl.name}
                      className="w-11 h-11 rounded-lg object-cover border border-[#C89B3C]/60 shrink-0"
                    />
                    <span className="text-[10px] text-slate-500 line-clamp-2">
                      {tpl.referenceLayoutNotes || 'قالب مرجعي مصور — يتم إعادة بناء التصميم بنص عربي نظيف.'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Template Actions */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditorForExisting(tpl)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 font-bold"
                >
                  <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                  <span>تعديل</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(tpl)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                >
                  <Copy className="w-3 h-3" />
                  <span>نسخ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTemplate(tpl)}
                  title="سجل الإصدارات"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <History className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {!tpl.isDefaultForType && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(tpl)}
                    title="تعيين كافتراضي"
                    className="p-1.5 rounded-lg border border-amber-200 text-amber-600 hover:bg-amber-50"
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleEnabled(tpl)}
                  title={tpl.enabled ? 'تعطيل القالب' : 'تفعيل القالب'}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  {tpl.enabled ? (
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {!tpl.isSystemPreset && isOwner && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tpl)}
                    title="حذف القالب المخصص"
                    className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Template Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0D1B30] border border-[#C89B3C]/60 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-display font-bold">
                  {editingTemplate ? `تعديل القالب: ${editingTemplate.name}` : 'إنشاء قالب تصميم جديد في الكتالوج'}
                </h3>
                <p className="text-xs text-slate-500">
                  الحفظ ينشئ إصداراً جديداً مع الاحتفاظ بالتاريخ الكامل وعدم المساس بالمخرجات القديمة المحفوظة.
                </p>
              </div>
              <button type="button" onClick={() => setEditorOpen(false)} className="p-1.5 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold">اسم القالب *</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">نوع المخرج ({ALL_CATALOG_OUTPUT_TYPES.length} نوعاً)</span>
                <select
                  value={draftOutputType}
                  onChange={(e) => setDraftOutputType(e.target.value as CatalogOutputType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                >
                  {ALL_CATALOG_OUTPUT_TYPES.map((ot) => (
                    <option key={ot} value={ot}>
                      {CATALOG_OUTPUT_TYPE_LABELS[ot]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">محرك التوليد المرتبط</span>
                <select
                  value={draftEngineTarget}
                  onChange={(e) => setDraftEngineTarget(e.target.value as CatalogEngineTarget)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {Object.entries(ENGINE_TARGET_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">لوحة الألوان (Poster Theme)</span>
                <select
                  value={draftThemeId}
                  onChange={(e) => setDraftThemeId(e.target.value as PosterThemeId)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {POSTER_THEME_OPTIONS.map((th) => (
                    <option key={th.id} value={th.id}>
                      {th.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">وضع تخطيط الاستوديو</span>
                <select
                  value={draftPosterMode}
                  onChange={(e) => setDraftPosterMode(e.target.value as PosterMode)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {POSTER_MODE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">نمط الرأس البصري</span>
                <select
                  value={draftVisualRules.headerStyle}
                  onChange={(e) =>
                    setDraftVisualRules((p) => ({
                      ...p,
                      headerStyle: e.target.value as DesignVisualRules['headerStyle'],
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {Object.entries(HEADER_STYLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-bold">وصف القالب</span>
              <input
                type="text"
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>

            {/* Visual Design Reference Template Upload & AI Vision Extraction */}
            <div className="rounded-2xl border border-[#C89B3C]/60 bg-amber-50/40 dark:bg-slate-900/60 p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-[#D4AF37] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#C89B3C]" />
                    <span>مكتبة قوالب التصميمات المصورة (صورة مرجعية للتنسيق)</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    ارفع صورة تصميم يعجبك ليقوم الذكاء باستخراج الألوان ونمط الترويسة وتطبيقها بنص عربي نظيف بدون كتابة مشوهة فوق الصورة.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer hover:border-[#C89B3C]">
                    <ImageIcon className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>{draftReferenceImageDataUrl ? 'تغيير الصورة المرجعية' : 'رفع صورة قالب مرجعي'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadReferenceImage}
                      className="hidden"
                    />
                  </label>

                  {draftReferenceImageDataUrl && (
                    <button
                      type="button"
                      disabled={analyzingImage}
                      onClick={() => void handleAnalyzeReferenceImageWithAi()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{analyzingImage ? 'جاري التحليل البصري...' : 'استخراج التنسيق بالذكاء (Vision)'}</span>
                    </button>
                  )}
                </div>
              </div>

              {draftReferenceImageDataUrl && (
                <div className="flex flex-col sm:flex-row items-start gap-3 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-2.5">
                  <img
                    src={draftReferenceImageDataUrl}
                    alt="معاينة القالب"
                    className="w-24 h-24 rounded-xl object-cover border border-[#C89B3C]/50 shrink-0"
                  />
                  <div className="flex-1 space-y-1.5 w-full">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        ملاحظات التخطيط المستخلصة (ترويسة / بطاقات / إطار):
                      </span>
                      <input
                        type="text"
                        value={draftReferenceLayoutNotes}
                        onChange={(e) => setDraftReferenceLayoutNotes(e.target.value)}
                        placeholder="وصف توزيع العناصر والألوان المستخرجة..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftReferenceImageDataUrl('');
                        setDraftReferenceLayoutNotes('');
                        setDraftExtractedStyleTokens(undefined);
                      }}
                      className="text-[11px] text-red-600 font-bold hover:underline"
                    >
                      إزالة الصورة المرجعية
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Color Pickers */}
            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2">
                <input
                  type="color"
                  value={draftVisualRules.primaryHex}
                  onChange={(e) => setDraftVisualRules((p) => ({ ...p, primaryHex: e.target.value }))}
                />
                <span className="font-semibold">اللون الرئيسي</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2">
                <input
                  type="color"
                  value={draftVisualRules.accentHex}
                  onChange={(e) => setDraftVisualRules((p) => ({ ...p, accentHex: e.target.value }))}
                />
                <span className="font-semibold">لون التمييز</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2">
                <input
                  type="color"
                  value={draftVisualRules.surfaceHex}
                  onChange={(e) => setDraftVisualRules((p) => ({ ...p, surfaceHex: e.target.value }))}
                />
                <span className="font-semibold">لون الخلفية</span>
              </label>
            </div>

            {/* Applicability Rules */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">شروط التفعيل التلقائي وأولوية الاختيار:</span>
                <label className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500">أولوية الترشيح:</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draftPriorityWeight}
                    onChange={(e) => setDraftPriorityWeight(Number(e.target.value))}
                  />
                  <span className="font-bold tabular-nums w-8 text-center text-[#0A192F] dark:text-[#D4AF37]">
                    {draftPriorityWeight}
                  </span>
                </label>
              </div>

              <div className="space-y-1">
                <span className="text-slate-500">الأنظمة التعليمية:</span>
                <div className="flex flex-wrap gap-1.5">
                  {CURRICULUM_EDUCATION_SYSTEMS.map((sys) => {
                    const active = draftSystems.includes(sys);
                    return (
                      <button
                        key={sys}
                        type="button"
                        onClick={() =>
                          setDraftSystems((prev) =>
                            active ? prev.filter((s) => s !== sys) : [...prev, sys]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border ${
                          active
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F] font-bold'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {sys}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-slate-500">المراحل الدراسية:</span>
                <div className="flex flex-wrap gap-1.5">
                  {CURRICULUM_STAGES_TREE.map((st) => {
                    const active = draftStages.includes(st.stage);
                    return (
                      <button
                        key={st.stage}
                        type="button"
                        onClick={() =>
                          setDraftStages((prev) =>
                            active ? prev.filter((s) => s !== st.stage) : [...prev, st.stage]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border ${
                          active
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F] font-bold'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {st.stage}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-slate-500">الصفوف الدراسية المخصصة (اختياري):</span>
                <div className="max-h-28 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
                  {CURRICULUM_STAGES_TREE.flatMap((st) => st.grades).map((gr) => {
                    const checked = draftGrades.includes(gr);
                    return (
                      <label key={gr} className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDraftGrades((prev) =>
                              checked ? prev.filter((g) => g !== gr) : [...prev, gr]
                            )
                          }
                        />
                        <span className="truncate">{gr}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-500">المواد المخصصة (افصل بفاصلة):</span>
                <input
                  type="text"
                  value={draftSubjectsText}
                  onChange={(e) => setDraftSubjectsText(e.target.value)}
                  placeholder="مثال: الدراسات الاجتماعية، التاريخ"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-bold">توجيهات التوليد الذكي وتنسيق المحتوى (Prompt Rules)</span>
              <textarea
                rows={3}
                value={draftPromptInstructions}
                onChange={(e) => setDraftPromptInstructions(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftEnabled}
                    onChange={(e) => setDraftEnabled(e.target.checked)}
                  />
                  <span>قالب مفعّل</span>
                </label>
                <label className="flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftDefaultForType}
                    onChange={(e) => setDraftDefaultForType(e.target.checked)}
                  />
                  <span>تعيين كافتراضي لهذا النوع</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveTemplate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 font-bold"
                >
                  <Save className="w-4 h-4 text-[#D4AF37]" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ القالب في الكتالوج'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {historyTemplate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0D1B30] border border-[#C89B3C]/60 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-display font-bold">سجل إصدارات القالب: {historyTemplate.name}</h3>
                <p className="text-xs text-slate-500">الإصدار النشط الحالي: v{historyTemplate.versionNumber}</p>
              </div>
              <button type="button" onClick={() => setHistoryTemplate(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {(historyTemplate.versionHistory || []).length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                هذا القالب لا يزال في إصداره الأول v{historyTemplate.versionNumber}. عند أي تعديل مستقبلي ستظهر كل النسخ السابقة هنا للاستعادة.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {historyTemplate.versionHistory.map((ver) => (
                  <div
                    key={ver.versionNumber}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0A192F] text-[#D4AF37] font-bold">
                          v{ver.versionNumber}
                        </span>
                        <span className="font-bold">{ver.name}</span>
                      </div>
                      {ver.summary && <p className="text-slate-600 dark:text-slate-300">{ver.summary}</p>}
                      <p className="text-[10px] text-slate-400">
                        {ver.createdAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                    {ver.versionNumber !== historyTemplate.versionNumber && (
                      <button
                        type="button"
                        onClick={() => handleRestoreTemplateVer(historyTemplate, ver.versionNumber)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] px-3 py-1.5 font-bold shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
