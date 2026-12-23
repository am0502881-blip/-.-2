import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  FileSearch,
  FolderTree,
  GitMerge,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { safeParseJsonResponse } from '../lib/clipboard';
import {
  applyIncrementalCurriculumMerge,
  makeId,
  normalizeArabicSearchText,
  runClientLegacyLibraryAudit,
  saveClassificationPreference,
  saveProductionJob,
  saveSettings,
  searchUnifiedLibrary,
} from '../services/platformService';
import {
  CURRICULUM_EDUCATION_SYSTEMS,
  CURRICULUM_STAGES_TREE,
  CURRICULUM_SUBJECTS_CATALOG,
  CURRICULUM_TERMS,
  DEFAULT_ACADEMIC_YEARS,
  type CurriculumEntry,
} from '../types/curriculum';
import type { Exam, LibraryItem, PlatformSettings, QuestionBankItem, StageType } from '../types';
import type { PublishedPosterDeck } from '../types/poster';
import {
  type ClassificationPreference,
  type CurriculumNotebook,
  type GeneratedContentProduct,
  type LegacyAuditCategory,
  type LegacyAuditIssue,
  type ProductionJob,
  type UnifiedSearchHit,
} from '../types/productionCenter';
import type { NavSection } from './DashboardView';

// ─────────────────────────────────────────────────────────────────────────────
// 1. Interactive Central Library Hierarchy Explorer
//    (Stage -> Grade -> Subject -> Units -> Lessons -> Attached Sources)
// ─────────────────────────────────────────────────────────────────────────────

interface SmartHierarchyExplorerProps {
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
  settings?: PlatformSettings;
  onPatchSettings?: (next: PlatformSettings) => void;
  onOpenLessonInCurriculum?: () => void;
  onOpenItemPreview?: (item: LibraryItem) => void;
  onOpenProductionCenter?: (prefill?: { stage?: string; grade?: string; subject?: string; system?: string }) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SmartHierarchyExplorer: React.FC<SmartHierarchyExplorerProps> = ({
  curriculumEntries,
  libraryItems,
  settings,
  onPatchSettings,
  onOpenLessonInCurriculum,
  onOpenItemPreview,
  onOpenProductionCenter,
  notify,
}) => {
  const [selectedStage, setSelectedStage] = useState<string>('');
  const [selectedGrade, setSelectedGrade] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});
  const [addingCustomOpen, setAddingCustomOpen] = useState(false);
  const [customType, setCustomType] = useState<'stage' | 'subject' | 'system'>('subject');
  const [customLabel, setCustomLabel] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const stageGroups = useMemo(() => {
    const map = new Map<string, Map<string, Map<string, Map<string, CurriculumEntry[]>>>>();
    for (const c of curriculumEntries) {
      if (c.status === 'مؤرشف') continue;
      const st = c.stage || 'أخرى';
      const gr = c.grade || 'غير محدد';
      const sub = c.subject || 'غير محدد';
      const unit = c.unit || 'الوحدة الأولى';
      if (!map.has(st)) map.set(st, new Map());
      const gMap = map.get(st)!;
      if (!gMap.has(gr)) gMap.set(gr, new Map());
      const sMap = gMap.get(gr)!;
      if (!sMap.has(sub)) sMap.set(sub, new Map());
      const uMap = sMap.get(sub)!;
      uMap.set(unit, [...(uMap.get(unit) || []), c]);
    }
    return map;
  }, [curriculumEntries]);

  const stagesList = useMemo(() => {
    const known = new Set([
      ...CURRICULUM_STAGES_TREE.map((s) => s.stage),
      ...(settings?.stages || []),
      ...Array.from(stageGroups.keys()),
    ]);
    return Array.from(known);
  }, [stageGroups, settings?.stages]);

  const gradesList = useMemo(() => {
    const activeStage = selectedStage || stagesList[0] || '';
    const treeGrades = CURRICULUM_STAGES_TREE.find((s) => s.stage === activeStage)?.grades || [];
    const dataGrades = Array.from(stageGroups.get(activeStage)?.keys() || []);
    return Array.from(new Set([...treeGrades, ...dataGrades]));
  }, [selectedStage, stagesList, stageGroups]);

  const activeStage = selectedStage || stagesList[0] || '';
  const activeGrade = selectedGrade && gradesList.includes(selectedGrade) ? selectedGrade : gradesList[0] || '';

  const subjectsList = useMemo(() => {
    const fromData = Array.from(stageGroups.get(activeStage)?.get(activeGrade)?.keys() || []);
    const allSubs = new Set([...fromData, ...(settings?.customSubjects || []), ...CURRICULUM_SUBJECTS_CATALOG]);
    return Array.from(allSubs);
  }, [stageGroups, activeStage, activeGrade, settings?.customSubjects]);

  const activeSubject = selectedSubject && subjectsList.includes(selectedSubject) ? selectedSubject : subjectsList[0] || '';

  const unitsMap = useMemo(() => {
    return stageGroups.get(activeStage)?.get(activeGrade)?.get(activeSubject) || new Map<string, CurriculumEntry[]>();
  }, [stageGroups, activeStage, activeGrade, activeSubject]);

  const attachedSourcesForEntry = (entry: CurriculumEntry) =>
    libraryItems.filter(
      (it) =>
        it.curriculumId === entry.id ||
        (normalizeArabicSearchText(it.grade) === normalizeArabicSearchText(entry.grade) &&
          normalizeArabicSearchText(it.subject) === normalizeArabicSearchText(entry.subject) &&
          it.lesson &&
          normalizeArabicSearchText(it.lesson) === normalizeArabicSearchText(entry.lesson))
    );

  const handleSaveCustomTaxonomy = async () => {
    const val = customLabel.trim();
    if (!val || !settings) return;
    setSavingCustom(true);
    try {
      const next: PlatformSettings = {
        ...settings,
        stages:
          customType === 'stage'
            ? Array.from(new Set([...(settings.stages || []), val]))
            : settings.stages,
        customSubjects:
          customType === 'subject'
            ? Array.from(new Set([...(settings.customSubjects || []), val]))
            : settings.customSubjects,
        subjects:
          customType === 'subject'
            ? Array.from(new Set([...(settings.subjects || []), val]))
            : settings.subjects,
        customEducationSystems:
          customType === 'system'
            ? Array.from(new Set([...(settings.customEducationSystems || []), val]))
            : settings.customEducationSystems,
      };
      await saveSettings(next);
      onPatchSettings?.(next);
      setCustomLabel('');
      setAddingCustomOpen(false);
      notify('success', `تمت إضافة "${val}" وتفعيلها في شجرة المكتبة دون أي تعديل برمجي.`);
    } catch {
      notify('error', 'تعذر حفظ التصنيف المخصص.');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#C89B3C]/45 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-sm sm:text-base font-display font-bold flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-[#C89B3C]" />
            <span>الشجرة الهرمية للمكتبة المركزية (المرحلة ← الصف ← المادة ← الوحدات ← الدروس)</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            تصفح المحتوى المدمج بالكامل وافتح أي منهج في مركز صناعة المحتوى لإنتاج المذكرة الرئيسية أو 15 مخرجاً تعليمياً.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {settings && (
            <button
              type="button"
              onClick={() => setAddingCustomOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] px-3 py-1.5 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة مرحلة / مادة / نظام جديد</span>
            </button>
          )}
          {onOpenProductionCenter && activeSubject && (
            <button
              type="button"
              onClick={() =>
                onOpenProductionCenter({
                  stage: activeStage,
                  grade: activeGrade,
                  subject: activeSubject,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3.5 py-1.5 text-xs font-bold"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>فتح في مركز صناعة المحتوى</span>
            </button>
          )}
        </div>
      </div>

      {addingCustomOpen && (
        <div className="rounded-xl bg-amber-50/60 dark:bg-slate-900/70 border border-[#C89B3C]/50 p-3 flex flex-wrap items-center gap-2 text-xs">
          <select
            value={customType}
            onChange={(e) => setCustomType(e.target.value as 'stage' | 'subject' | 'system')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
          >
            <option value="subject">مادة دراسية جديدة</option>
            <option value="stage">مرحلة دراسية جديدة</option>
            <option value="system">نظام تعليمي جديد</option>
          </select>
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="اكتب الاسم المطلوب إضافته للشجرة..."
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5"
          />
          <button
            type="button"
            disabled={savingCustom}
            onClick={() => void handleSaveCustomTaxonomy()}
            className="rounded-lg bg-[#0A192F] text-white px-4 py-1.5 font-bold"
          >
            {savingCustom ? 'جاري الحفظ...' : 'إضافة وتفعيل'}
          </button>
        </div>
      )}

      {/* 3-Column Tree Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5 bg-slate-50/70 dark:bg-slate-900/40">
          <span className="font-bold text-slate-500 block px-1">1. المرحلة التعليمية</span>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {stagesList.map((st) => {
              const count = Array.from(stageGroups.get(st)?.values() || []).reduce(
                (acc, gMap) =>
                  acc +
                  Array.from(gMap.values()).reduce(
                    (sAcc, uMap) =>
                      sAcc + Array.from(uMap.values()).reduce((uAcc, arr) => uAcc + arr.length, 0),
                    0
                  ),
                0
              );
              const active = st === activeStage;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setSelectedStage(st);
                    setSelectedGrade('');
                    setSelectedSubject('');
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-right font-semibold ${
                    active ? 'bg-[#0A192F] text-[#D4AF37]' : 'hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{st}</span>
                  <span className="text-[10px] tabular-nums opacity-80">{count} درس</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5 bg-slate-50/70 dark:bg-slate-900/40">
          <span className="font-bold text-slate-500 block px-1">2. الصف الدراسي</span>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {gradesList.map((gr) => {
              const count = Array.from(stageGroups.get(activeStage)?.get(gr)?.values() || []).reduce(
                (acc, uMap) =>
                  acc + Array.from(uMap.values()).reduce((uAcc, arr) => uAcc + arr.length, 0),
                0
              );
              const active = gr === activeGrade;
              return (
                <button
                  key={gr}
                  type="button"
                  onClick={() => {
                    setSelectedGrade(gr);
                    setSelectedSubject('');
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-right font-semibold ${
                    active ? 'bg-[#0A192F] text-[#D4AF37]' : 'hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{gr}</span>
                  <span className="text-[10px] tabular-nums opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5 bg-slate-50/70 dark:bg-slate-900/40">
          <span className="font-bold text-slate-500 block px-1">3. المادة الدراسية</span>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {subjectsList.map((sub) => {
              const uMap = stageGroups.get(activeStage)?.get(activeGrade)?.get(sub);
              const count = uMap
                ? Array.from(uMap.values()).reduce((uAcc, arr) => uAcc + arr.length, 0)
                : 0;
              const active = sub === activeSubject;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubject(sub)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-right font-semibold ${
                    active ? 'bg-[#0A192F] text-[#D4AF37]' : 'hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{sub}</span>
                  <span className="text-[10px] tabular-nums opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Units -> Lessons -> Attached Sources Accordion */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            الوحدات والدروس المدمجة في ({activeGrade} — {activeSubject}):
          </span>
          {onOpenLessonInCurriculum && (
            <button
              type="button"
              onClick={onOpenLessonInCurriculum}
              className="text-[#C89B3C] font-bold hover:underline"
            >
              إدارة في مركز المناهج ←
            </button>
          )}
        </div>

        {unitsMap.size === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
            لا توجد وحدات مسجلة لهذا الصف وهذه المادة بعد — يمكنك لصق نص أو رفع PDF في تبويب "الإضافة والدمج الذكي" ليُضاف فوراً إلى هذه الشجرة.
          </div>
        ) : (
          Array.from(unitsMap.entries()).map(([unitName, entries]) => {
            const open = expandedUnits[unitName] !== false;
            return (
              <div
                key={unitName}
                className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedUnits((p) => ({ ...p, [unitName]: !open }))}
                  className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 text-xs font-bold"
                >
                  <span className="flex items-center gap-2 text-[#0A192F] dark:text-[#D4AF37]">
                    {open ? <ChevronDown className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                    <span>{unitName}</span>
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">{entries.length} دروس</span>
                </button>

                {open && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#0D1B30]">
                    {entries
                      .slice()
                      .sort((a, b) => (a.lessonOrder || 1) - (b.lessonOrder || 1))
                      .map((entry) => {
                        const attached = attachedSourcesForEntry(entry);
                        return (
                          <div key={entry.id} className="p-3.5 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {entry.lesson}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    {entry.approvedForOutputs ? `معتمد v${entry.activeVersionNumber}` : entry.status}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 line-clamp-2">
                                  {entry.summary || entry.extractedText?.slice(0, 140)}
                                </p>
                              </div>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {(entry.keyConcepts || []).length} مصطلح · {attached.length} ملف مرفق
                              </span>
                            </div>

                            {attached.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {attached.map((src) => (
                                  <button
                                    key={src.id}
                                    type="button"
                                    onClick={() => onOpenItemPreview?.(src)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:border-[#C89B3C] border border-transparent px-2.5 py-1 text-[11px]"
                                  >
                                    <BookOpen className="w-3 h-3 text-[#C89B3C]" />
                                    <span className="truncate max-w-[180px]">{src.title}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. Smart Auto-Classify & Incremental Curriculum Merge Modal
//    (Paste Text OR Upload File -> Certainty Score Gating -> Learned Preference -> Safe Merge)
// ─────────────────────────────────────────────────────────────────────────────

interface SmartAutoClassifyModalProps {
  open: boolean;
  onClose: () => void;
  settings?: PlatformSettings;
  libraryItems?: LibraryItem[];
  curriculumEntries: CurriculumEntry[];
  curriculumNotebooks: CurriculumNotebook[];
  generatedProducts: GeneratedContentProduct[];
  classificationPreferences: ClassificationPreference[];
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SmartAutoClassifyModal: React.FC<SmartAutoClassifyModalProps> = ({
  open,
  onClose,
  settings,
  libraryItems = [],
  curriculumEntries,
  curriculumNotebooks,
  generatedProducts,
  classificationPreferences,
  onRefresh,
  notify,
}) => {
  const [titleHint, setTitleHint] = useState('');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileMime, setFileMime] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [merging, setMerging] = useState(false);

  // Analyzed classification state
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [certaintyScore, setCertaintyScore] = useState(0);
  const [certaintyReason, setCertaintyReason] = useState('');
  const [relationship, setRelationship] = useState('new_lesson_in_unit');
  const [classificationSource, setClassificationSource] = useState<'ai' | 'manual' | 'preference'>('ai');

  const [academicYear, setAcademicYear] = useState(settings?.academicYears?.[0] || DEFAULT_ACADEMIC_YEARS[1] || '2026 / 2027');
  const [educationSystem, setEducationSystem] = useState<string>('التعليم العام');
  const [stage, setStage] = useState<StageType>('المرحلة الإعدادية');
  const [grade, setGrade] = useState<string>('الصف الثاني الإعدادي');
  const [term, setTerm] = useState<string>('الترم الأول');
  const [subject, setSubject] = useState<string>('الدراسات الاجتماعية');
  const [unit, setUnit] = useState('الوحدة الأولى');
  const [lesson, setLesson] = useState('');
  const [topic, setTopic] = useState('');
  const [contentType, setContentType] = useState('شرح');
  const [summary, setSummary] = useState('');
  const [objectivesText, setObjectivesText] = useState('');
  const [conceptsText, setConceptsText] = useState('');
  const [overwriteApproved, setOverwriteApproved] = useState(false);
  const [saveAsPreference, setSaveAsPreference] = useState(true);

  if (!open) return null;

  const threshold = settings?.aiWorkflowConfig?.certaintyThresholdPct ?? 75;
  const requiresConfirmation =
    certaintyScore < threshold || relationship === 'update_existing_lesson';

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtracting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const headers = await getAuthHeader();
      const resp = await fetch('/api/library/extract', { method: 'POST', headers, body: fd });
      const data = await safeParseJsonResponse<{
        extractedText?: string;
        fileName?: string;
        fileMime?: string;
        warning?: string;
        error?: string;
      }>(resp);
      if (!resp.ok) throw new Error(data.error || 'تعذر قراءة الملف.');
      setFileName(data.fileName || file.name);
      setFileMime(data.fileMime || file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : ''));
      if (!titleHint.trim()) setTitleHint(file.name.replace(/\.[^.]+$/, ''));
      if (data.extractedText) {
        setRawText((prev) =>
          prev.trim() && data.extractedText
            ? `${prev.trim()}\n\n${data.extractedText}`
            : data.extractedText || prev
        );
        notify('success', `تم استخراج نص "${file.name}" — اضغط الآن "تحليل واقتراح التصنيف التلقائي".`);
      } else if (data.warning) {
        notify('info', data.warning);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل استخراج الملف.');
    } finally {
      setExtracting(false);
    }
  };

  const handleAnalyzeAndClassify = async () => {
    if (!rawText.trim()) {
      notify('error', 'يرجى لصق النص التعليمي أو رفع ملف أولاً.');
      return;
    }
    setAnalyzing(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/library/smart-classify-merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          rawText: rawText.trim(),
          titleHint: titleHint.trim(),
          preferences: classificationPreferences.slice(0, 20),
          existingEntries: curriculumEntries.slice(0, 60).map((e) => ({
            id: e.id,
            academicYear: e.academicYear,
            educationSystem: e.educationSystem,
            stage: e.stage,
            grade: e.grade,
            term: e.term,
            subject: e.subject,
            unit: e.unit,
            lesson: e.lesson,
            approvedForOutputs: e.approvedForOutputs,
            activeVersionNumber: e.activeVersionNumber,
          })),
        }),
      });
      const data = await safeParseJsonResponse<{
        ok?: boolean;
        error?: string;
        suggestion?: {
          title: string;
          academicYear: string;
          educationSystem: string;
          stage: StageType;
          grade: string;
          term: string;
          subject: string;
          unit: string;
          lesson: string;
          topic: string;
          contentType: string;
          summary: string;
          objectives: string[];
          keyConcepts: string[];
          certaintyScore: number;
          certaintyReason: string;
          relationshipToExisting: string;
          classificationSource: 'ai' | 'manual' | 'preference';
        };
      }>(resp);
      if (!resp.ok || !data.suggestion) throw new Error(data.error || 'تعذر التحليل التلقائي.');
      const sg = data.suggestion;
      if (!titleHint.trim() && sg.title) setTitleHint(sg.title);
      if (sg.academicYear) setAcademicYear(sg.academicYear);
      if (sg.educationSystem) setEducationSystem(sg.educationSystem);
      if (sg.stage) setStage(sg.stage);
      if (sg.grade) setGrade(sg.grade);
      if (sg.term) setTerm(sg.term);
      if (sg.subject) setSubject(sg.subject);
      if (sg.unit) setUnit(sg.unit);
      if (sg.lesson) setLesson(sg.lesson);
      if (sg.topic) setTopic(sg.topic);
      if (sg.contentType) setContentType(sg.contentType);
      setSummary(sg.summary || '');
      setObjectivesText((sg.objectives || []).join('\n'));
      setConceptsText((sg.keyConcepts || []).join('، '));
      setCertaintyScore(Number(sg.certaintyScore) || 70);
      setCertaintyReason(sg.certaintyReason || '');
      setRelationship(sg.relationshipToExisting || 'new_lesson_in_unit');
      setClassificationSource(sg.classificationSource || 'ai');
      setHasAnalyzed(true);
      notify('success', `تم تحليل المحتوى بدرجة ثقة ${sg.certaintyScore}% — راجع البيانات ثم اضغط اعتماد ودمج.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تحليل النص.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCommitMerge = async () => {
    if (!rawText.trim() || !unit.trim() || !lesson.trim()) {
      notify('error', 'يرجى تحديد الوحدة واسم الدرس والنص قبل الدمج في المنهج.');
      return;
    }
    setMerging(true);
    try {
      const now = new Date().toISOString();
      const jobId = makeId('job');
      const res = await applyIncrementalCurriculumMerge({
        incoming: {
          academicYear,
          educationSystem,
          stage,
          grade,
          term,
          subject,
          unit: unit.trim(),
          lesson: lesson.trim(),
          topic: topic.trim(),
          contentType,
          summary: summary.trim() || rawText.trim().slice(0, 350),
          objectives: objectivesText.split('\n').map((s) => s.trim()).filter(Boolean),
          keyConcepts: conceptsText.split(/[،,\n]/).map((s) => s.trim()).filter(Boolean),
          extractedText: rawText.trim(),
          sourceTitle: titleHint.trim() || `${unit.trim()} — ${lesson.trim()}`,
          fileName: fileName || undefined,
          fileMime: fileMime || undefined,
          confidenceScore: certaintyScore || 85,
          classificationSource: requiresConfirmation ? 'manual' : classificationSource,
        },
        existingCurriculum: curriculumEntries,
        existingLibrary: libraryItems,
        overwriteExistingApproved: overwriteApproved,
        notebooks: curriculumNotebooks,
        products: generatedProducts,
      });

      if (saveAsPreference) {
        const keywords = Array.from(
          new Set(
            `${lesson} ${topic} ${conceptsText}`
              .split(/\s+|[،,]/)
              .map((w) => w.trim())
              .filter((w) => w.length >= 3)
          )
        )
          .slice(0, 6)
          .join(' ');
        if (keywords) {
          await saveClassificationPreference({
            keywordSignature: keywords,
            stage,
            grade,
            system: educationSystem,
            subject,
            unit: unit.trim(),
            lesson: lesson.trim(),
            contentType,
            existingPrefs: classificationPreferences,
          });
        }
      }

      await saveProductionJob({
        id: jobId,
        jobType: 'smart_classify_merge',
        title: `دمج ذكي: ${lesson.trim()} (${subject})`,
        status: 'مكتمل',
        progressPct: 100,
        resultEntityId: res.entry.id,
        resultEntityType: 'curriculumEntry',
        createdAt: now,
        updatedAt: now,
      });

      const impactMsg =
        res.flaggedNotebooks.length + res.flaggedProducts.length > 0
          ? ` (تم تنبيه ${res.flaggedNotebooks.length} مذكرة و${res.flaggedProducts.length} مخرج بوجود تحديث مصدري)`
          : '';
      const actionMsg =
        res.mergeAction === 'created_new'
          ? 'تم إنشاء درس جديد ودمجه في شجرة المنهج والمكتبة.'
          : res.mergeAction === 'queued_pending_overwrite'
          ? 'تم حفظ الإضافة في مسودة المراجعة لحماية الدرس المعتمد الحالي.'
          : 'تم الدمج التراكمي للوحدة/الدرس مع حفظ الإصدار السابق.';

      notify('success', `${actionMsg}${impactMsg}`);
      await onRefresh();
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل الدمج التراكمي.');
    } finally {
      setMerging(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-3xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-4 shadow-2xl my-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base sm:text-lg font-display font-bold flex items-center gap-2">
              <GitMerge className="w-5 h-5 text-[#C89B3C]" />
              <span>محرك اللصق والرفع ← التصنيف التلقائي ← الدمج التراكمي في المنهج</span>
            </h3>
            <p className="text-xs text-slate-500">
              الصق نصاً أو ارفع ملف PDF/Word/صور ليتم تحليله ودمجه داخل نفس المنهج دون تكرار أو طمس للدروس المعتمدة.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input Zone */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="sm:col-span-2 block space-y-1">
            <span className="font-bold">عنوان مبدئي / اسم الملف (اختياري)</span>
            <input
              type="text"
              value={titleHint}
              onChange={(e) => setTitleHint(e.target.value)}
              placeholder="مثال: الوحدة الثانية — الحملة الفرنسية..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </label>
          <div className="flex items-end">
            <label className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C89B3C] bg-amber-50/50 dark:bg-slate-900 px-3 py-2 font-bold cursor-pointer hover:bg-amber-50">
              <Upload className="w-4 h-4 text-[#C89B3C]" />
              <span>{extracting ? 'جاري الاستخراج...' : 'رفع PDF / Word / صورة'}</span>
              <input
                type="file"
                accept="application/pdf,.pdf,.docx,.txt,.md,image/*"
                onChange={handleFileUpload}
                disabled={extracting}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-bold">النص التعليمي المراد تحليله ودمجه في المكتبة المركزية *</span>
          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="الصق هنا درساً أو جزء وحدة أو تعريفات أو أسئلة..."
            className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 leading-relaxed"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={analyzing || !rawText.trim()}
            onClick={() => void handleAnalyzeAndClassify()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            <span>{analyzing ? 'جاري تحليل النص وتحديد المنهج...' : 'تحليل واقتراح التصنيف التلقائي'}</span>
          </button>

          {hasAnalyzed && (
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`px-2.5 py-1 rounded-lg font-bold tabular-nums ${
                  certaintyScore >= threshold
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                نسبة الثقة: {certaintyScore}%
              </span>
              <span className="text-slate-500">{certaintyReason}</span>
            </div>
          )}
        </div>

        {hasAnalyzed && requiresConfirmation && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {relationship === 'update_existing_lesson'
                  ? 'رُصد تطابق مع درس موجود في المكتبة! سيتم دمجه تراكمياً بأمان أو إيداعه بمسودة مراجعة لحماية المحتوى المعتمد.'
                  : `درجة اليقين أقل من الحد المطلوب (${threshold}%) — يرجى مراجعة الحقول أدناه قبل الاعتماد.`}
              </p>
            </div>
          </div>
        )}

        {/* Editable Classification Form */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">النظام التعليمي</span>
              <select
                value={educationSystem}
                onChange={(e) => setEducationSystem(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5"
              >
                {Array.from(new Set([...CURRICULUM_EDUCATION_SYSTEMS, ...(settings?.customEducationSystems || [])])).map(
                  (sys) => (
                    <option key={sys} value={sys}>
                      {sys}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">المرحلة</span>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as StageType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5"
              >
                {Array.from(new Set([...CURRICULUM_STAGES_TREE.map((s) => s.stage), ...(settings?.stages || [])])).map(
                  (st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">الصف الدراسي</span>
              <input
                type="text"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">المادة</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">الوحدة *</span>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">الدرس *</span>
              <input
                type="text"
                value={lesson}
                onChange={(e) => setLesson(e.target.value)}
                placeholder="اسم الدرس..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">الفصل الدراسي</span>
              <select
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5"
              >
                {CURRICULUM_TERMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">نوع المحتوى</span>
              <input
                type="text"
                value={contentType}
                onChange={(e) => setContentType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">ملخص تلقائي</span>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">المفاهيم والمصطلحات المستخرجة</span>
              <textarea
                rows={2}
                value={conceptsText}
                onChange={(e) => setConceptsText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsPreference}
                  onChange={(e) => setSaveAsPreference(e.target.checked)}
                />
                <span>تعلّم تفضيل التصنيف هذا تلقائياً مستقبلاً</span>
              </label>
              {relationship === 'update_existing_lesson' && (
                <label className="flex items-center gap-1.5 cursor-pointer text-amber-800 dark:text-amber-300 font-semibold">
                  <input
                    type="checkbox"
                    checked={overwriteApproved}
                    onChange={(e) => setOverwriteApproved(e.target.checked)}
                  />
                  <span>دمج فوري مع حفظ نسخة الإصدار السابق (بدلاً من المسودة)</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={merging || !rawText.trim() || !lesson.trim()}
                onClick={() => void handleCommitMerge()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 font-bold disabled:opacity-50"
              >
                {merging ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{merging ? 'جاري الدمج في المنهج...' : 'اعتماد ودمج في المكتبة والمنهج'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. Unified Cross-Library Search across ALL 7 Entity Types
// ─────────────────────────────────────────────────────────────────────────────

interface UnifiedCrossLibrarySearchProps {
  libraryItems: LibraryItem[];
  curriculumEntries: CurriculumEntry[];
  curriculumNotebooks: CurriculumNotebook[];
  generatedProducts: GeneratedContentProduct[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  publishedPosterDecks: PublishedPosterDeck[];
  onNavigateToSection?: (section: NavSection, subAction?: string) => void;
  onPreviewLibraryItem?: (item: LibraryItem) => void;
}

export const UnifiedCrossLibrarySearch: React.FC<UnifiedCrossLibrarySearchProps> = ({
  libraryItems,
  curriculumEntries,
  curriculumNotebooks,
  generatedProducts,
  questionBank,
  exams,
  publishedPosterDecks,
  onNavigateToSection,
  onPreviewLibraryItem,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<UnifiedSearchHit['sourceType'] | 'all'>('all');

  const hits = useMemo(() => {
    if (!query.trim()) return [];
    const rawHits = searchUnifiedLibrary({
      queryText: query,
      libraryItems,
      curriculumEntries,
      curriculumNotebooks,
      generatedProducts,
      questionBank,
      exams,
      publishedPosterDecks,
    });
    return typeFilter === 'all' ? rawHits : rawHits.filter((h) => h.sourceType === typeFilter);
  }, [
    query,
    typeFilter,
    libraryItems,
    curriculumEntries,
    curriculumNotebooks,
    generatedProducts,
    questionBank,
    exams,
    publishedPosterDecks,
  ]);

  const handleOpenHit = (hit: UnifiedSearchHit) => {
    if (hit.sourceType === 'library') {
      const found = libraryItems.find((i) => i.id === hit.id);
      if (found) onPreviewLibraryItem?.(found);
      return;
    }
    if (hit.sourceType === 'curriculum') onNavigateToSection?.('curriculum_hub');
    else if (hit.sourceType === 'notebook' || hit.sourceType === 'product')
      onNavigateToSection?.('production_center');
    else if (hit.sourceType === 'question') onNavigateToSection?.('question_bank');
    else if (hit.sourceType === 'exam') onNavigateToSection?.('exams');
    else if (hit.sourceType === 'poster') onNavigateToSection?.('poster_studio');
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="space-y-1">
        <h3 className="text-sm sm:text-base font-display font-bold flex items-center gap-2">
          <FileSearch className="w-4 h-4 text-[#C89B3C]" />
          <span>البحث الموحد الشامل عبر 7 قواعد معرفية بالمنصة</span>
        </h3>
        <p className="text-[11px] text-slate-500">
          ابحث بأي كلمة أو مصطلح عبر: الملفات، الدروس الرسمية، المذكرات المستمرة، الـ 15 مخرجاً، بنك الأسئلة، الامتحانات، والبوسترات.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="اكتب كلمة بحث أو عنوان درس أو مفهوم..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2.5 text-xs sm:text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as UnifiedSearchHit['sourceType'] | 'all')}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
        >
          <option value="all">كل المصادر (7)</option>
          <option value="curriculum">دروس المناهج</option>
          <option value="library">ملفات المكتبة</option>
          <option value="notebook">المذكرات المستمرة</option>
          <option value="product">المخرجات المنتجة</option>
          <option value="question">بنك الأسئلة</option>
          <option value="exam">الامتحانات</option>
          <option value="poster">البوسترات</option>
        </select>
      </div>

      {query.trim() ? (
        hits.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">
            لم يتم العثور على نتائج مطابقة لـ "{query}" في النطاق المحدد.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hits.map((hit) => (
              <button
                key={`${hit.sourceType}_${hit.id}`}
                type="button"
                onClick={() => handleOpenHit(hit)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] p-3 text-right space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-[#0A192F] text-[#D4AF37] font-bold">
                    {hit.sourceTypeLabel}
                  </span>
                  <span className="text-slate-400 tabular-nums">تطابق {hit.matchedScore}</span>
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                  {hit.title}
                </p>
                <p className="text-[11px] text-slate-500">{hit.subtitle}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                  {hit.snippet}
                </p>
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-xs text-slate-500">
          ابدأ بكتابة أي كلمة أعلاه لعرض النتائج المرتبة فوراً مع روابط الفتح المباشر.
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. Legacy Library Non-Destructive Audit & Batch Action Scanner
// ─────────────────────────────────────────────────────────────────────────────

const AUDIT_CATEGORY_LABELS: Record<LegacyAuditCategory, string> = {
  uncategorized_library_item: 'ملفات غير مصنفة بالكامل',
  unlinked_curriculum: 'ملفات غير مربوطة بالمنهج الموحد',
  empty_or_short_lesson: 'دروس ناقصة أو قصيرة المحتوى',
  duplicate_content: 'تكرارات محتملة في العناوين',
  unsummarized_source: 'مصادر غنية بلا ملخص منتج بعد',
  exam_missing_answer_key: 'امتحانات ناقصة الإجابة النموذجية',
  infographic_candidate: 'ملفات مرشحة للإنفوجرافيك متعدد الصفحات',
  stale_notebook: 'مذكرات رئيسية غير محدثة أو غير مكتملة',
};

interface LegacyLibraryScannerPanelProps {
  libraryItems: LibraryItem[];
  curriculumEntries: CurriculumEntry[];
  exams: Exam[];
  curriculumNotebooks: CurriculumNotebook[];
  generatedProducts: GeneratedContentProduct[];
  publishedPosterDecks: PublishedPosterDeck[];
  classificationPreferences: ClassificationPreference[];
  onRefresh: () => Promise<void>;
  onNavigateToSection?: (section: NavSection, subAction?: string) => void;
  onOpenProductionCenter?: (prefill?: { stage?: string; grade?: string; subject?: string; system?: string }) => void;
  onOpenPosterPrefill?: (item: LibraryItem) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const LegacyLibraryScannerPanel: React.FC<LegacyLibraryScannerPanelProps> = ({
  libraryItems,
  curriculumEntries,
  exams,
  curriculumNotebooks,
  generatedProducts,
  publishedPosterDecks,
  classificationPreferences,
  onRefresh,
  onNavigateToSection,
  onOpenProductionCenter,
  onOpenPosterPrefill,
  notify,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);

  const report = useMemo(
    () =>
      runClientLegacyLibraryAudit({
        libraryItems,
        curriculumEntries,
        exams,
        curriculumNotebooks,
        generatedProducts,
        publishedPosterDecks,
      }),
    [libraryItems, curriculumEntries, exams, curriculumNotebooks, generatedProducts, publishedPosterDecks]
  );

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleBatchFixSelected = async () => {
    if (selectedIds.length === 0) {
      notify('info', 'حدد عنصراً واحداً على الأقل من نتائج الفحص أولاً.');
      return;
    }
    setBatchBusy(true);
    try {
      const chosenIssues = report.issues.filter((iss) => selectedIds.includes(iss.id));
      let fixedCount = 0;
      const headers = await getAuthHeader();
      const now = new Date().toISOString();

      for (const issue of chosenIssues) {
        if (
          issue.entityType === 'libraryItem' &&
          (issue.category === 'uncategorized_library_item' || issue.category === 'unlinked_curriculum')
        ) {
          const item = libraryItems.find((i) => i.id === issue.entityId);
          if (!item) continue;
          let unit = item.unit || 'الوحدة الأولى';
          let lesson = item.lesson || item.title;
          let subject = item.subject || 'اللغة العربية';
          let grade = item.grade || 'الصف الأول الإعدادي';
          let stage = item.stage || 'المرحلة الإعدادية';
          let system = item.system || 'التعليم العام';
          let summary = item.description || item.extractedText.slice(0, 280);
          let keyConcepts: string[] = [];

          if (issue.category === 'uncategorized_library_item') {
            const resp = await fetch('/api/library/smart-classify-merge', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                rawText: item.extractedText || item.title,
                titleHint: item.title,
                preferences: classificationPreferences.slice(0, 15),
                existingEntries: curriculumEntries.slice(0, 40).map((e) => ({
                  id: e.id,
                  academicYear: e.academicYear,
                  educationSystem: e.educationSystem,
                  stage: e.stage,
                  grade: e.grade,
                  term: e.term,
                  subject: e.subject,
                  unit: e.unit,
                  lesson: e.lesson,
                  approvedForOutputs: e.approvedForOutputs,
                  activeVersionNumber: e.activeVersionNumber,
                })),
              }),
            });
            if (resp.ok) {
              const data = await safeParseJsonResponse<{
                suggestion?: {
                  unit?: string;
                  lesson?: string;
                  subject?: string;
                  grade?: string;
                  stage?: StageType;
                  educationSystem?: string;
                  summary?: string;
                  keyConcepts?: string[];
                };
              }>(resp);
              if (data.suggestion) {
                unit = data.suggestion.unit || unit;
                lesson = data.suggestion.lesson || lesson;
                subject = data.suggestion.subject || subject;
                grade = data.suggestion.grade || grade;
                stage = (data.suggestion.stage || stage) as StageType;
                system = data.suggestion.educationSystem || system;
                summary = data.suggestion.summary || summary;
                keyConcepts = data.suggestion.keyConcepts || [];
              }
            }
          }

          await applyIncrementalCurriculumMerge({
            incoming: {
              academicYear: item.academicYear || '2026 / 2027',
              educationSystem: system,
              stage,
              grade,
              term: 'الترم الأول',
              subject,
              unit,
              lesson,
              contentType: item.contentType || 'شرح',
              summary,
              objectives: [],
              keyConcepts,
              extractedText: item.extractedText || item.title,
              sourceTitle: item.title,
              fileName: item.fileName,
              fileMime: item.fileMime,
              confidenceScore: 80,
              classificationSource: 'ai',
            },
            existingCurriculum: curriculumEntries,
            existingLibrary: libraryItems,
            overwriteExistingApproved: false,
            notebooks: curriculumNotebooks,
            products: generatedProducts,
          });
          fixedCount += 1;
        }
      }

      const job: ProductionJob = {
        id: makeId('job'),
        jobType: 'legacy_audit_batch',
        title: `معالجة انتقائية لـ ${chosenIssues.length} عنصر من فحص المكتبة القديمة`,
        status: 'مكتمل',
        progressPct: 100,
        createdAt: now,
        updatedAt: now,
      };
      await saveProductionJob(job);

      setSelectedIds([]);
      await onRefresh();
      notify(
        'success',
        fixedCount > 0
          ? `تمت معالجة وربط ${fixedCount} عنصر بنجاح دون المساس بالملفات المعتمدة الأخرى.`
          : 'تم تسجيل المهمة الانتقائية — افتح مركز صناعة المحتوى لاستكمال باقي أنواع المخرجات المختارة.'
      );
    } catch {
      notify('error', 'حدث خطأ أثناء تنفيذ المعالجة الجماعية.');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleSingleIssueAction = (issue: LegacyAuditIssue) => {
    if (issue.category === 'infographic_candidate') {
      const it = libraryItems.find((x) => x.id === issue.entityId);
      if (it && onOpenPosterPrefill) {
        onOpenPosterPrefill(it);
        return;
      }
    }
    if (issue.category === 'stale_notebook' || issue.category === 'unsummarized_source') {
      onOpenProductionCenter?.({
        stage: issue.metadata?.stage,
        grade: issue.metadata?.grade,
        subject: issue.metadata?.subject,
      });
      return;
    }
    if (issue.category === 'exam_missing_answer_key') {
      onNavigateToSection?.('exams');
      return;
    }
    if (issue.category === 'empty_or_short_lesson') {
      onNavigateToSection?.('curriculum_hub');
      return;
    }
    toggleSelect(issue.id);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-sm sm:text-base font-display font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#C89B3C]" />
            <span>فحص المكتبة القديمة والإصلاح الانتقائي غير الإتلافي</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            تم فحص {report.summary.totalScanned} عنصراً عبر 8 معايير جودة؛ لا يتم حذف أو استبدال أي ملف قديم دون تحديدك الصريح.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            disabled={batchBusy}
            onClick={() => void handleBatchFixSelected()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
          >
            {batchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
            <span>تنفيذ التصنيف والربط للمحدد ({selectedIds.length})</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 block">غير مصنف / غير مربوط</span>
          <span className="text-lg font-extrabold text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
            {report.summary.uncategorizedCount + report.summary.unlinkedCount}
          </span>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 block">دروس ناقصة المحتوى</span>
          <span className="text-lg font-extrabold text-amber-600 tabular-nums">
            {report.summary.incompleteCount}
          </span>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 block">مرشح لملخص / إنفوجرافيك</span>
          <span className="text-lg font-extrabold text-emerald-600 tabular-nums">
            {report.summary.unsummarizedCount + report.summary.infographicCandidatesCount}
          </span>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 block">مذكرات أو مفاتيح إجابة ناقصة</span>
          <span className="text-lg font-extrabold text-rose-600 tabular-nums">
            {report.summary.staleNotebooksCount + report.summary.missingKeysCount}
          </span>
        </div>
      </div>

      {report.issues.length === 0 ? (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 p-6 text-center text-xs text-emerald-800 dark:text-emerald-300 font-bold">
          المكتبة القديمة والحديثة مكتملة ومترابطة بالكامل ولا توجد ثغرات مكتشفة!
        </div>
      ) : (
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {report.issues.map((issue) => {
            const checked = selectedIds.includes(issue.id);
            return (
              <div
                key={issue.id}
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  checked
                    ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[240px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(issue.id)}
                    className="mt-1"
                  />
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          issue.severity === 'high'
                            ? 'bg-rose-100 text-rose-800'
                            : issue.severity === 'medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {AUDIT_CATEGORY_LABELS[issue.category]}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{issue.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">{issue.detail}</p>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => handleSingleIssueAction(issue)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
                >
                  {issue.suggestedActionLabel}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
