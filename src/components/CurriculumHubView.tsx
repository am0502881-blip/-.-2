import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  GitCompare,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Network,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { safeParseJsonResponse } from '../lib/clipboard';
import {
  ALL_CURRICULUM_STATUSES,
  CURRICULUM_BRANCHES,
  CURRICULUM_EDUCATION_SYSTEMS,
  CURRICULUM_STAGES_TREE,
  CURRICULUM_SUBJECTS_CATALOG,
  CURRICULUM_SYSTEM_COMPATIBILITY,
  CURRICULUM_TERMS,
  DEFAULT_ACADEMIC_YEARS,
  DEFAULT_CURRICULUM_SCHEDULE,
  type CurriculumApprovalStatus,
  type CurriculumDiffReport,
  type CurriculumEntry,
  type CurriculumPendingDraft,
  type CurriculumScheduleConfig,
  type CurriculumSourceItem,
  type CurriculumSyncRun,
  type CurriculumWorkflowStatus,
} from '../types/curriculum';
import {
  ALL_CATALOG_OUTPUT_TYPES,
  CATALOG_OUTPUT_TYPE_LABELS,
  type CatalogOutputType,
  type DesignCatalogTemplate,
} from '../types/designCatalog';
import { selectTemplateForTask } from '../services/designCatalogEngine';
import {
  approveCurriculumEntry,
  deleteCurriculumEntryById,
  makeId,
  restoreCurriculumVersion,
  saveCurriculumEntry,
  saveCurriculumSyncRun,
  saveExamWithSealedAnswerKey,
  saveLibraryItem,
  saveMultipleCurriculumEntries,
  saveQuestionBankItem,
  saveSettings,
} from '../services/platformService';
import { DEFAULT_PAPER_DESIGN, type Exam, type LibraryItem, type PlatformSettings, type QuestionBankItem, type QuestionItem } from '../types';
import type {
  CompletenessAuditReport,
  PosterDeckBlueprint,
  PosterDensityMode,
  PosterFidelityMode,
  PosterLaunchPrefill,
  PosterPageSize,
} from '../types/poster';

import type { CurriculumNotebook } from '../types/productionCenter';
import { CurriculumCompletenessPanel, CurriculumVersionDiffViewer } from './CurriculumCompletenessPanel';

export interface CurriculumHubViewProps {
  curriculumEntries: CurriculumEntry[];
  syncRuns: CurriculumSyncRun[];
  designCatalog: DesignCatalogTemplate[];
  curriculumNotebooks?: CurriculumNotebook[];
  libraryItems?: LibraryItem[];
  settings: PlatformSettings;
  isOwner: boolean;
  readOnlyDemo?: boolean;
  onRefresh: () => Promise<void> | void;
  onPatchLocalState?: (patch: {
    curriculumEntries?: CurriculumEntry[];
    syncRuns?: CurriculumSyncRun[];
    settings?: PlatformSettings;
  }) => void;
  onLaunchPoster: (prefill: PosterLaunchPrefill) => void;
  onCreateExamFromCurriculum: (entry: CurriculumEntry) => void;
  onOpenProductionCenter?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type HubSubTab = 'approved_browser' | 'review_queue' | 'versions_runs' | 'unified_generator';

interface DiscoverCandidate {
  actionType: 'new_entry' | 'update_diff' | 'update_unapproved' | 'unchanged_approved';
  existingEntryId?: string;
  academicYear: string;
  educationSystem: string;
  branch?: string;
  stage: string;
  grade: string;
  term: string;
  subject: string;
  unit: string;
  unitOrder?: number;
  lesson: string;
  lessonOrder: number;
  summary: string;
  objectives: string[];
  keyConcepts: string[];
  extractedText: string;
  sources: CurriculumSourceItem[];
  status: CurriculumWorkflowStatus;
  approvalStatus: CurriculumApprovalStatus;
  diffReport?: CurriculumDiffReport;
  missingReason?: string;
}

interface GeneratedMindMap {
  title: string;
  subtitle?: string;
  rootLabel: string;
  markdownSummary?: string;
  branches: Array<{
    title: string;
    color?: string;
    summary?: string;
    nodes: Array<{
      title: string;
      details?: string;
      children?: string[];
    }>;
  }>;
}

interface UnifiedGenerationResponse {
  ok: boolean;
  outputType: CatalogOutputType;
  resolvedQuery: Record<string, string>;
  matchedEntries: Array<{ id: string; unit: string; lesson: string; activeVersionNumber: number }>;
  matchedTemplate?: DesignCatalogTemplate | null;
  title?: string;
  instructions?: string;
  examQuestions?: QuestionItem[];
  mindMap?: GeneratedMindMap;
  posterBlueprint?: PosterDeckBlueprint;
  markdownSummary?: string;
  auditReport?: CompletenessAuditReport;
  lineage: {
    academicYear: string;
    educationSystem: string;
    curriculumId: string;
    curriculumVersionId: number;
    curriculumSourceIds: string[];
    designTemplateId: string;
    designTemplateName: string;
    matchedEntryCount: number;
  };
}

const STATUS_BADGE_COLORS: Record<CurriculumWorkflowStatus, string> = {
  'جديد': 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200',
  'قيد البحث': 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-900/40 dark:text-sky-200',
  'تم العثور على مصدر': 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/40 dark:text-blue-200',
  'تم تحميل الملف': 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-900/40 dark:text-indigo-200',
  'تم استخراج النص': 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-900/40 dark:text-teal-200',
  'يحتاج مراجعة': 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200',
  'توجد اختلافات مع النسخة السابقة': 'bg-orange-100 text-orange-800 border-orange-400 dark:bg-orange-900/40 dark:text-orange-200',
  'معتمد': 'bg-emerald-100 text-emerald-800 border-emerald-400 dark:bg-emerald-900/40 dark:text-emerald-200',
  'غير مكتمل': 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-900/40 dark:text-yellow-200',
  'تعذر العثور على الملف': 'bg-red-100 text-red-800 border-red-300 dark:bg-red-900/40 dark:text-red-200',
  'مؤرشف': 'bg-slate-200 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400',
};

const TIER_LABEL: Record<string, string> = {
  official_moe: 'مصدر رسمي (وزارة التربية والتعليم)',
  official_azhar: 'مصدر رسمي (الأزهر الشريف)',
  trusted_edu: 'مصدر تعليمي موثوق',
  manual_upload: 'ملف / إدخال يدوي من المعلم',
};

export const CurriculumHubView: React.FC<CurriculumHubViewProps> = ({
  curriculumEntries,
  syncRuns,
  designCatalog,
  curriculumNotebooks = [],
  libraryItems = [],
  settings,
  readOnlyDemo,
  onRefresh,
  onPatchLocalState,
  onLaunchPoster,
  onCreateExamFromCurriculum,
  onOpenProductionCenter,
  notify,
}) => {
  const academicYearOptions = useMemo(() => {
    const set = new Set<string>([
      ...DEFAULT_ACADEMIC_YEARS,
      ...(settings.academicYears || []),
      ...curriculumEntries.map((e) => e.academicYear).filter(Boolean),
    ]);
    return Array.from(set);
  }, [settings.academicYears, curriculumEntries]);

  const educationSystemOptions = useMemo(() => {
    const set = new Set<string>([
      ...CURRICULUM_EDUCATION_SYSTEMS,
      ...(settings.customEducationSystems || []),
      ...curriculumEntries.map((e) => e.educationSystem).filter(Boolean),
    ]);
    return Array.from(set);
  }, [settings.customEducationSystems, curriculumEntries]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>([
      ...CURRICULUM_SUBJECTS_CATALOG,
      ...(settings.subjects || []),
      ...(settings.customSubjects || []),
      ...curriculumEntries.map((e) => e.subject).filter(Boolean),
    ]);
    return Array.from(set);
  }, [settings.subjects, settings.customSubjects, curriculumEntries]);

  // Active Cascading Filters
  const [subTab, setSubTab] = useState<HubSubTab>('approved_browser');
  const [selectedYear, setSelectedYear] = useState<string>(
    settings.curriculumSchedule?.defaultAcademicYear || academicYearOptions[1] || academicYearOptions[0] || '2026 / 2027'
  );
  const [selectedSystem, setSelectedSystem] = useState<string>('التعليم العام');
  const [selectedBranch, setSelectedBranch] = useState<string>('عام');
  const [selectedStage, setSelectedStage] = useState<string>('المرحلة الإعدادية');
  const [selectedGrade, setSelectedGrade] = useState<string>('الصف الثاني الإعدادي');
  const [selectedTerm, setSelectedTerm] = useState<string>('الترم الأول');
  const [selectedSubject, setSelectedSubject] = useState<string>('الدراسات الاجتماعية');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllGradesInSystem, setShowAllGradesInSystem] = useState(true);
  const [queueStatusFilter, setQueueStatusFilter] = useState<CurriculumWorkflowStatus | 'all_pending'>('all_pending');

  // Adding custom Academic Year / Education System
  const [newYearInput, setNewYearInput] = useState('');
  const [showAddYear, setShowAddYear] = useState(false);
  const [newSystemInput, setNewSystemInput] = useState('');
  const [showAddSystem, setShowAddSystem] = useState(false);

  // Schedule Modal
  const [showSchedulePanel, setShowSchedulePanel] = useState(false);
  const [scheduleDraft, setScheduleDraft] = useState<CurriculumScheduleConfig>(
    settings.curriculumSchedule || DEFAULT_CURRICULUM_SCHEDULE
  );
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Discovery / Refresh State
  const [showDiscoverOptions, setShowDiscoverOptions] = useState(false);
  const [customSearchHints, setCustomSearchHints] = useState('');
  const [customUrlsText, setCustomUrlsText] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [autoPopulating, setAutoPopulating] = useState(false);
  const [lastDiscoverNotice, setLastDiscoverNotice] = useState<string | null>(null);

  // Manual Entry / Fetch Modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [manualUnit, setManualUnit] = useState('الوحدة الأولى');
  const [manualLesson, setManualLesson] = useState('');
  const [manualLessonOrder, setManualLessonOrder] = useState(1);
  const [manualSummary, setManualSummary] = useState('');
  const [manualObjectivesText, setManualObjectivesText] = useState('');
  const [manualConceptsText, setManualConceptsText] = useState('');
  const [manualExtractedText, setManualExtractedText] = useState('');
  const [manualSourceUrl, setManualSourceUrl] = useState('');
  const [manualSourceTitle, setManualSourceTitle] = useState('');
  const [manualSources, setManualSources] = useState<CurriculumSourceItem[]>([]);
  const [manualApproveNow, setManualApproveNow] = useState(true);
  const [fetchingSource, setFetchingSource] = useState(false);
  const [savingManual, setSavingManual] = useState(false);

  // Review Queue Inline Editing / Diff View
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [reviewTextOverride, setReviewTextOverride] = useState('');
  const [reviewSummaryOverride, setReviewSummaryOverride] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewUrlFetch, setReviewUrlFetch] = useState('');
  const [processingReviewId, setProcessingReviewId] = useState<string | null>(null);

  // Version Inspector
  const [versionEntryId, setVersionEntryId] = useState<string>('');

  // Unified Generator State
  const [genPrompt, setGenPrompt] = useState('');
  const [genOutputType, setGenOutputType] = useState<CatalogOutputType>('final_revision');
  const [genSelectedEntryIds, setGenSelectedEntryIds] = useState<string[]>([]);
  const [genTemplateId, setGenTemplateId] = useState<string>(''); // empty = auto-select
  const [genQuestionCount, setGenQuestionCount] = useState<number>(8);
  const [genFidelityMode, setGenFidelityMode] = useState<PosterFidelityMode>('light_rephrase');
  const [genDensity, setGenDensity] = useState<PosterDensityMode>('balanced');
  const [genPageSize, setGenPageSize] = useState<PosterPageSize>('a4_portrait');
  const [genIncludeIllustrations, setGenIncludeIllustrations] = useState<boolean>(true);
  const [generatingOutput, setGeneratingOutput] = useState(false);
  const [genResult, setGenResult] = useState<UnifiedGenerationResponse | null>(null);
  const [savingGenerated, setSavingGenerated] = useState(false);

  const compatibleStages = useMemo(() => {
    const allowed = CURRICULUM_SYSTEM_COMPATIBILITY[selectedSystem];
    if (!allowed) return CURRICULUM_STAGES_TREE;
    return CURRICULUM_STAGES_TREE.filter((s) => allowed.includes(s.stage));
  }, [selectedSystem]);

  const gradesForStage = useMemo(() => {
    const found = CURRICULUM_STAGES_TREE.find((s) => s.stage === selectedStage);
    return found ? found.grades : CURRICULUM_STAGES_TREE[0].grades;
  }, [selectedStage]);

  const handleSelectSystem = (sys: string) => {
    setSelectedSystem(sys);
    const allowed = CURRICULUM_SYSTEM_COMPATIBILITY[sys];
    if (allowed && !allowed.includes(selectedStage)) {
      const nextStage = allowed[0];
      setSelectedStage(nextStage);
      const stObj = CURRICULUM_STAGES_TREE.find((s) => s.stage === nextStage);
      if (stObj && stObj.grades[0]) {
        setSelectedGrade(stObj.grades[0]);
      }
    }
  };

  const handleSelectStage = (stage: string) => {
    setSelectedStage(stage);
    const stObj = CURRICULUM_STAGES_TREE.find((s) => s.stage === stage);
    if (stObj && stObj.grades.length > 0 && !stObj.grades.includes(selectedGrade)) {
      setSelectedGrade(stObj.grades[0]);
    }
  };

  // Filtered sets respecting STRICT educational system & year separation
  const systemYearEntries = useMemo(() => {
    return curriculumEntries.filter(
      (e) => e.educationSystem === selectedSystem && e.academicYear === selectedYear
    );
  }, [curriculumEntries, selectedSystem, selectedYear]);

  const approvedBrowserEntries = useMemo(() => {
    return systemYearEntries
      .filter((e) => e.approvedForOutputs && e.status !== 'مؤرشف')
      .filter((e) => {
        if (!showAllGradesInSystem) {
          if (selectedGrade && e.grade !== selectedGrade) return false;
          if (selectedSubject && e.subject !== selectedSubject) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          return (
            e.lesson.toLowerCase().includes(q) ||
            e.unit.toLowerCase().includes(q) ||
            e.subject.toLowerCase().includes(q) ||
            e.grade.toLowerCase().includes(q) ||
            e.summary.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (a.unitOrder || 1) - (b.unitOrder || 1) || (a.lessonOrder || 1) - (b.lessonOrder || 1));
  }, [systemYearEntries, showAllGradesInSystem, selectedGrade, selectedSubject, searchQuery]);

  const reviewQueueEntries = useMemo(() => {
    return curriculumEntries
      .filter((e) => e.educationSystem === selectedSystem && e.academicYear === selectedYear)
      .filter((e) => {
        if (queueStatusFilter === 'all_pending') {
          return e.status !== 'معتمد' && e.status !== 'مؤرشف';
        }
        return e.status === queueStatusFilter;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [curriculumEntries, selectedSystem, selectedYear, queueStatusFilter]);

  const pendingReviewCount = useMemo(
    () =>
      curriculumEntries.filter(
        (e) => e.status !== 'معتمد' && e.status !== 'مؤرشف'
      ).length,
    [curriculumEntries]
  );

  const approvedCount = useMemo(
    () => curriculumEntries.filter((e) => e.approvedForOutputs).length,
    [curriculumEntries]
  );

  const selectedCatalogResolution = useMemo(() => {
    return selectTemplateForTask(designCatalog, {
      outputType: genOutputType,
      stage: selectedStage,
      system: selectedSystem,
      subject: selectedSubject,
      explicitTemplateId: genTemplateId || undefined,
    });
  }, [designCatalog, genOutputType, selectedStage, selectedSystem, selectedSubject, genTemplateId]);

  const handleAddAcademicYear = async () => {
    const clean = newYearInput.trim();
    if (!clean) return;
    if (readOnlyDemo) {
      notify('info', 'في وضع العرض التجريبي لا يمكن تعديل الإعدادات.');
      return;
    }
    const nextYears = Array.from(new Set([...(settings.academicYears || DEFAULT_ACADEMIC_YEARS), clean]));
    const updatedSettings: PlatformSettings = { ...settings, academicYears: nextYears };
    await saveSettings(updatedSettings);
    onPatchLocalState?.({ settings: updatedSettings });
    setSelectedYear(clean);
    setNewYearInput('');
    setShowAddYear(false);
    notify('success', `تمت إضافة العام الدراسي "${clean}" وتفعيله.`);
  };

  const handleAddEducationSystem = async () => {
    const clean = newSystemInput.trim();
    if (!clean) return;
    if (readOnlyDemo) {
      notify('info', 'في وضع العرض التجريبي لا يمكن تعديل الأنظمة.');
      return;
    }
    const nextSystems = Array.from(new Set([...(settings.customEducationSystems || []), clean]));
    const updatedSettings: PlatformSettings = { ...settings, customEducationSystems: nextSystems };
    await saveSettings(updatedSettings);
    onPatchLocalState?.({ settings: updatedSettings });
    setSelectedSystem(clean);
    setNewSystemInput('');
    setShowAddSystem(false);
    notify('success', `تم إنشاء نظام تعليمي مستقل باسم "${clean}".`);
  };

  const handleSaveSchedule = async () => {
    if (readOnlyDemo) return;
    setSavingSchedule(true);
    try {
      const nextDate = scheduleDraft.enabled
        ? new Date(Date.now() + scheduleDraft.intervalDays * 86400_000).toISOString()
        : undefined;
      const nextSchedule: CurriculumScheduleConfig = {
        ...scheduleDraft,
        nextPlannedRunAt: nextDate,
      };
      const updatedSettings: PlatformSettings = { ...settings, curriculumSchedule: nextSchedule };
      await saveSettings(updatedSettings);
      onPatchLocalState?.({ settings: updatedSettings });
      setShowSchedulePanel(false);
      notify('success', 'تم حفظ إعدادات الجدولة الدورية للمناهج الدراسية.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حفظ إعدادات الجدولة.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDiscoverUpdates = async () => {
    if (readOnlyDemo) {
      notify('info', 'البحث الحي في المصادر الرسمية متاح في حساب المعلم المتصل.');
      return;
    }
    setDiscovering(true);
    setLastDiscoverNotice(null);
    try {
      const headers = await getAuthHeader();
      const customUrls = customUrlsText
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter((s) => s.startsWith('http'));

      const scopedExisting = curriculumEntries
        .filter(
          (e) =>
            e.academicYear === selectedYear &&
            e.educationSystem === selectedSystem &&
            e.grade === selectedGrade &&
            e.subject === selectedSubject
        )
        .map((e) => ({
          id: e.id,
          unit: e.unit,
          lesson: e.lesson,
          lessonOrder: e.lessonOrder,
          summary: e.summary,
          keyConcepts: e.keyConcepts,
          extractedText: e.extractedText,
          approvedForOutputs: e.approvedForOutputs,
          activeVersionNumber: e.activeVersionNumber,
        }));

      const resp = await fetch('/api/curriculum/discover-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          academicYear: selectedYear,
          educationSystem: selectedSystem,
          branch: selectedBranch,
          stage: selectedStage,
          grade: selectedGrade,
          term: selectedTerm,
          subject: selectedSubject,
          customSearchHints,
          customUrls,
          existingEntries: scopedExisting,
        }),
      });
      const data = await safeParseJsonResponse<{
        error?: string;
        candidates?: DiscoverCandidate[];
        runSummary?: Partial<CurriculumSyncRun>;
        fallbackNotice?: string;
      }>(resp);
      if (!resp.ok) {
        throw new Error(data.error || 'تعذر تشغيل محرك تحديث المناهج.');
      }

      const candidates = (data.candidates || []) as DiscoverCandidate[];
      const now = new Date().toISOString();
      const entriesToSave: CurriculumEntry[] = [];

      for (const c of candidates) {
        const existing = c.existingEntryId
          ? curriculumEntries.find((e) => e.id === c.existingEntryId)
          : undefined;

        if (existing && existing.approvedForOutputs) {
          if (c.actionType === 'unchanged_approved') {
            entriesToSave.push({ ...existing, lastCheckedAt: now, updatedAt: now });
          } else {
            // Preserve approved content untouched and store pendingDraft + diffReport!
            const pendingDraft: CurriculumPendingDraft = {
              summary: c.summary,
              objectives: c.objectives,
              keyConcepts: c.keyConcepts,
              extractedText: c.extractedText,
              sources: c.sources,
              detectedAt: now,
              searchNotes: c.diffReport?.summary,
            };
            entriesToSave.push({
              ...existing,
              status: 'توجد اختلافات مع النسخة السابقة',
              approvalStatus: 'pending_review',
              pendingDraft,
              diffReport: c.diffReport,
              lastCheckedAt: now,
              updatedAt: now,
            });
          }
        } else {
          entriesToSave.push({
            id: existing?.id || makeId('cur'),
            academicYear: c.academicYear || selectedYear,
            educationSystem: c.educationSystem || selectedSystem,
            branch: c.branch || selectedBranch,
            stage: c.stage || selectedStage,
            grade: c.grade || selectedGrade,
            term: c.term || selectedTerm,
            subject: c.subject || selectedSubject,
            unit: c.unit,
            unitOrder: c.unitOrder || 1,
            lesson: c.lesson,
            lessonOrder: c.lessonOrder || 1,
            summary: c.summary,
            objectives: c.objectives || [],
            keyConcepts: c.keyConcepts || [],
            extractedText: c.extractedText || '',
            sources: c.sources || [],
            status: c.status,
            approvalStatus: c.approvalStatus,
            approvedForOutputs: false,
            activeVersionNumber: existing?.activeVersionNumber || 1,
            versions: existing?.versions || [],
            missingReason: c.missingReason,
            lastCheckedAt: now,
            createdAt: existing?.createdAt || now,
            updatedAt: now,
          });
        }
      }

      if (entriesToSave.length > 0) {
        await saveMultipleCurriculumEntries(entriesToSave);
      }

      const runSummary = data.runSummary || {};
      const syncRun: CurriculumSyncRun = {
        id: makeId('syncrun'),
        academicYear: selectedYear,
        educationSystem: selectedSystem,
        stage: selectedStage,
        grade: selectedGrade,
        subject: selectedSubject,
        foundCount: Number(runSummary.foundCount) || 0,
        missingCount: Number(runSummary.missingCount) || 0,
        diffCount: Number(runSummary.diffCount) || 0,
        status: runSummary.status || 'completed',
        notes: runSummary.notes || 'تم الفحص عبر المصادر الرسمية.',
        sourcesChecked: Array.isArray(runSummary.sourcesChecked) ? runSummary.sourcesChecked : [],
        createdAt: now,
      };
      await saveCurriculumSyncRun(syncRun);

      // Update lastAutoRunAt if schedule enabled
      if (settings.curriculumSchedule?.enabled) {
        const nextSched: CurriculumScheduleConfig = {
          ...settings.curriculumSchedule,
          lastAutoRunAt: now,
        };
        await saveSettings({ ...settings, curriculumSchedule: nextSched });
      }

      await onRefresh();
      const summaryMsg = `اكتمل التحديث (${selectedGrade} — ${selectedSubject} — ${selectedSystem}): تم العثور على ${syncRun.foundCount} درس، فروقات مرصودة: ${syncRun.diffCount}، غير متاح/يحتاج مراجعة: ${syncRun.missingCount}.${
        data.fallbackNotice ? ` (${data.fallbackNotice})` : ''
      }`;
      setLastDiscoverNotice(summaryMsg);
      notify(syncRun.foundCount > 0 ? 'success' : 'info', summaryMsg);
      if (candidates.some((c) => c.status !== 'معتمد')) {
        setSubTab('review_queue');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل تحديث المناهج.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleQuickAutoPopulate = async () => {
    if (readOnlyDemo) {
      notify('info', 'التعبئة الذكية متاحة في حساب المعلم المتصل.');
      return;
    }
    setAutoPopulating(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/curriculum/auto-populate-stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          academicYear: selectedYear,
          educationSystem: selectedSystem,
          branch: selectedBranch,
          stage: selectedStage,
          grade: selectedGrade,
          term: selectedTerm,
          subject: selectedSubject,
          lessonCount: 4,
        }),
      });
      const rawBody = await resp.text();
      let data: {
        lessons?: CurriculumEntry[];
        entries?: CurriculumEntry[];
        citations?: Array<{ title: string; uri: string }>;
        fallbackNotice?: string;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawBody) as typeof data;
      } catch {
        data = { error: !resp.ok ? `تعذر قراءة استجابة الخادم (HTTP ${resp.status}).` : undefined };
      }
      const list =
        Array.isArray(data.lessons) && data.lessons.length > 0
          ? data.lessons
          : Array.isArray(data.entries)
          ? data.entries
          : [];
      if (!resp.ok || list.length === 0) {
        throw new Error(data.error || 'تعذر جلب دروس المرحلة عبر بحث Google.');
      }
      const now = new Date().toISOString();
      let savedCount = 0;
      for (const lsn of list) {
        const entry: CurriculumEntry = {
          id: makeId('cur'),
          academicYear: selectedYear,
          educationSystem: selectedSystem,
          branch: selectedBranch,
          stage: selectedStage,
          grade: selectedGrade,
          term: selectedTerm,
          subject: selectedSubject,
          unit: lsn.unit || 'الوحدة الأولى',
          unitOrder: lsn.unitOrder || 1,
          lesson: lsn.lesson,
          lessonOrder: lsn.lessonOrder || savedCount + 1,
          summary: lsn.summary || '',
          objectives: lsn.objectives || [],
          keyConcepts: lsn.keyConcepts || [],
          extractedText: lsn.extractedText || lsn.summary || lsn.lesson,
          sources: lsn.sources || [],
          status: 'معتمد',
          approvalStatus: 'approved',
          approvedForOutputs: true,
          activeVersionNumber: 1,
          versions: [],
          createdAt: now,
          updatedAt: now,
        };
        await saveCurriculumEntry(entry);
        await approveCurriculumEntry(entry, 'جلب واعتماد عبر بحث Google الرسمي');
        savedCount += 1;
      }
      await onRefresh();
      setShowAllGradesInSystem(false);
      setSubTab('approved_browser');
      const citesCount = Array.isArray(data.citations) ? data.citations.length : 0;
      notify(
        'success',
        `تم البحث وإضافة واعتماد ${savedCount} دروس لـ "${selectedGrade} — ${selectedSubject}"${
          citesCount > 0 ? ` (مستندة إلى ${citesCount} مصدر)` : ''
        } ومزامنتها مع المكتبة التعليمية!${data.fallbackNotice ? ` · ${data.fallbackNotice}` : ''}`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر التعبئة التلقائية للمرحلة.');
    } finally {
      setAutoPopulating(false);
    }
  };

  const openManualModal = (entry?: CurriculumEntry) => {
    if (entry) {
      setEditingEntryId(entry.id);
      setManualUnit(entry.unit);
      setManualLesson(entry.lesson);
      setManualLessonOrder(entry.lessonOrder || 1);
      setManualSummary(entry.summary || '');
      setManualObjectivesText((entry.objectives || []).join('\n'));
      setManualConceptsText((entry.keyConcepts || []).join('، '));
      setManualExtractedText(entry.extractedText || '');
      setManualSources(entry.sources || []);
      setManualApproveNow(entry.approvedForOutputs);
    } else {
      setEditingEntryId(null);
      setManualUnit('الوحدة الأولى');
      setManualLesson('');
      setManualLessonOrder(systemYearEntries.length + 1);
      setManualSummary('');
      setManualObjectivesText('');
      setManualConceptsText('');
      setManualExtractedText('');
      setManualSources([]);
      setManualApproveNow(true);
    }
    setManualSourceUrl('');
    setManualSourceTitle('');
    setManualModalOpen(true);
  };

  const handleFetchUrlIntoManual = async () => {
    if (!manualSourceUrl.trim()) return;
    setFetchingSource(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/curriculum/fetch-source', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ url: manualSourceUrl.trim() }),
      });
      const res = await safeParseJsonResponse<{
        ok?: boolean;
        url?: string;
        domain?: string;
        tier?: CurriculumSourceItem['tier'];
        fileType?: CurriculumSourceItem['fileType'];
        reliabilityScore?: number;
        checksum?: string;
        excerpt?: string;
        extractedText?: string;
        missingReason?: string;
        error?: string;
      }>(resp);
      if (!resp.ok) throw new Error(res.error || 'تعذر جلب الرابط.');

      const src: CurriculumSourceItem = {
        id: makeId('src'),
        title: manualSourceTitle.trim() || `مصدر رسمي (${res.domain || 'رابط'})`,
        url: res.url || manualSourceUrl.trim(),
        domain: res.domain || 'external',
        tier: res.tier || 'trusted_edu',
        fileType: res.fileType || 'html',
        reliabilityScore: Number(res.reliabilityScore) || 70,
        fetchedAt: new Date().toISOString(),
        status: res.ok ? 'extracted' : 'missing',
        checksum: res.checksum || undefined,
        excerpt: res.excerpt || undefined,
        notes: res.missingReason || undefined,
      };
      setManualSources((prev) => [src, ...prev]);
      const pulledText = (res.extractedText || '').trim();
      if (pulledText) {
        setManualExtractedText((prev) => (prev ? `${prev}\n\n${pulledText}` : pulledText));
        if (!manualSummary) setManualSummary(pulledText.slice(0, 320));
        notify('success', `تم سحب النص واستخراجه من ${src.domain} (موثوقية ${src.reliabilityScore}%).`);
      } else {
        notify('error', res.missingReason || 'تعذر استخراج نص من الرابط، تم توثيق الحالة كملف غير متاح.');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل الاتصال بالمصدر.');
    } finally {
      setFetchingSource(false);
    }
  };

  const handleUploadFileIntoManual = async (file: File) => {
    setFetchingSource(true);
    try {
      if (file.size > 50 * 1024 * 1024) {
        throw new Error('حجم الملف يتجاوز الحد المسموح (50 ميجابايت).');
      }
      const headers = await getAuthHeader();
      const fd = new FormData();
      fd.append('file', file);
      const resp = await fetch('/api/curriculum/fetch-source', {
        method: 'POST',
        headers: { ...headers },
        body: fd,
      });
      const rawBody = await resp.text();
      let res: {
        fileType?: 'pdf' | 'html' | 'docx' | 'text' | 'manual';
        checksum?: string;
        excerpt?: string;
        extractedText?: string;
        missingReason?: string;
        error?: string;
      } = {};
      try {
        res = JSON.parse(rawBody) as typeof res;
      } catch {
        res = { error: !resp.ok ? `تعذر قراءة الملف (HTTP ${resp.status}).` : undefined };
      }
      if (!resp.ok) throw new Error(res.error || 'تعذر تحليل الملف.');

      const src: CurriculumSourceItem = {
        id: makeId('src'),
        title: file.name,
        url: '',
        domain: 'manual_upload',
        tier: 'manual_upload',
        fileType: res.fileType || 'manual',
        reliabilityScore: 100,
        fetchedAt: new Date().toISOString(),
        status: res.extractedText ? 'extracted' : 'missing',
        checksum: res.checksum,
        excerpt: res.excerpt,
        notes: res.missingReason,
      };
      const extractedText = (res.extractedText || '').trim();
      setManualSources((prev) => [src, ...prev]);
      if (extractedText) {
        setManualExtractedText((prev) => (prev ? `${prev}\n\n${extractedText}` : extractedText));
        if (!manualLesson) setManualLesson(file.name.replace(/\.[^.]+$/, ''));
        if (!manualSummary) setManualSummary(extractedText.slice(0, 320));
        notify('success', `تم استخراج نص الملف "${file.name}" بنجاح.`);
      } else {
        notify('error', res.missingReason || 'الملف لا يحتوي على نص قابل للاستخراج (قد يكون مصوراً/سكان).');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل رفع الملف.');
    } finally {
      setFetchingSource(false);
    }
  };

  const handleSaveManualEntry = async () => {
    if (!manualLesson.trim() || !manualUnit.trim()) {
      notify('error', 'يرجى إدخال اسم الوحدة واسم الدرس.');
      return;
    }
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي للعرض فقط.');
      return;
    }
    setSavingManual(true);
    try {
      const existing = editingEntryId ? curriculumEntries.find((e) => e.id === editingEntryId) : undefined;
      const now = new Date().toISOString();
      const objectives = manualObjectivesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const keyConcepts = manualConceptsText
        .split(/[،,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const finalSources =
        manualSources.length > 0
          ? manualSources
          : [
              {
                id: makeId('src'),
                title: `إدخال مباشر من المعلم (${selectedSubject})`,
                url: '',
                domain: 'manual_upload',
                tier: 'manual_upload' as const,
                fileType: 'manual' as const,
                reliabilityScore: 100,
                fetchedAt: now,
                status: 'extracted' as const,
              },
            ];

      const draftEntry: CurriculumEntry = {
        id: existing?.id || makeId('cur'),
        academicYear: existing?.academicYear || selectedYear,
        educationSystem: existing?.educationSystem || selectedSystem,
        branch: existing?.branch || selectedBranch,
        stage: existing?.stage || selectedStage,
        grade: existing?.grade || selectedGrade,
        term: existing?.term || selectedTerm,
        subject: existing?.subject || selectedSubject,
        unit: manualUnit.trim(),
        unitOrder: existing?.unitOrder || 1,
        lesson: manualLesson.trim(),
        lessonOrder: Number(manualLessonOrder) || 1,
        summary: manualSummary.trim() || manualExtractedText.slice(0, 260),
        objectives,
        keyConcepts,
        extractedText: manualExtractedText.trim(),
        sources: finalSources,
        status: manualApproveNow ? 'معتمد' : 'يحتاج مراجعة',
        approvalStatus: manualApproveNow ? 'approved' : 'pending_review',
        approvedForOutputs: manualApproveNow,
        activeVersionNumber: existing?.activeVersionNumber || 1,
        versions: existing?.versions || [],
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (manualApproveNow) {
        await approveCurriculumEntry(draftEntry, 'اعتماد يدوي مباشر من المعلم');
      } else {
        await saveCurriculumEntry(draftEntry);
      }
      await onRefresh();
      setManualModalOpen(false);
      notify('success', `تم حفظ الدرس "${draftEntry.lesson}" بنجاح (${draftEntry.status}).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حفظ الدرس.');
    } finally {
      setSavingManual(false);
    }
  };

  const openReviewInspector = (entry: CurriculumEntry) => {
    setActiveReviewId(entry.id);
    setReviewTextOverride(entry.pendingDraft?.extractedText ?? entry.extractedText ?? '');
    setReviewSummaryOverride(entry.pendingDraft?.summary ?? entry.summary ?? '');
    setReviewNotes(entry.reviewNotes || '');
    setReviewUrlFetch('');
  };

  const handleFetchUrlInReview = async (entry: CurriculumEntry) => {
    if (!reviewUrlFetch.trim()) return;
    setProcessingReviewId(entry.id);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/curriculum/fetch-source', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ url: reviewUrlFetch.trim() }),
      });
      const res = await safeParseJsonResponse<{
        extractedText?: string;
        missingReason?: string;
        error?: string;
      }>(resp);
      if (!resp.ok) throw new Error(res.error || 'تعذر جلب الملف.');
      if (res.extractedText) {
        setReviewTextOverride(res.extractedText);
        if (!reviewSummaryOverride) setReviewSummaryOverride(res.extractedText.slice(0, 320));
        notify('success', 'تم استخراج النص من الرابط وتحديثه في معاينة المراجعة.');
      } else {
        notify('error', res.missingReason || 'تعذر استخراج النص — الملف غير متاح.');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل سحب الرابط.');
    } finally {
      setProcessingReviewId(null);
    }
  };

  const handleApproveReviewItem = async (entry: CurriculumEntry) => {
    if (readOnlyDemo) return;
    setProcessingReviewId(entry.id);
    try {
      const patchedEntry: CurriculumEntry = entry.pendingDraft
        ? {
            ...entry,
            pendingDraft: {
              ...entry.pendingDraft,
              summary: reviewSummaryOverride || entry.pendingDraft.summary,
              extractedText: reviewTextOverride || entry.pendingDraft.extractedText,
            },
          }
        : {
            ...entry,
            summary: reviewSummaryOverride || entry.summary,
            extractedText: reviewTextOverride || entry.extractedText,
          };
      await approveCurriculumEntry(patchedEntry, reviewNotes || undefined);
      await onRefresh();
      setActiveReviewId(null);
      notify('success', `تم اعتماد "${entry.lesson}" وتفعيله الآن لجميع مخرجات المنصة.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر اعتماد المنهج.');
    } finally {
      setProcessingReviewId(null);
    }
  };

  const handleRejectDraftKeepApproved = async (entry: CurriculumEntry) => {
    if (readOnlyDemo) return;
    setProcessingReviewId(entry.id);
    try {
      await saveCurriculumEntry({
        ...entry,
        pendingDraft: undefined,
        diffReport: undefined,
        status: entry.approvedForOutputs ? 'معتمد' : 'يحتاج مراجعة',
        approvalStatus: entry.approvedForOutputs ? 'approved' : 'needs_revision',
        reviewNotes: reviewNotes || 'تم رفض المسودة المكتشفة والإبقاء على النسخة المعتمدة.',
      });
      await onRefresh();
      setActiveReviewId(null);
      notify('info', 'تم رفض التحديث المقترح والإبقاء على النسخة المعتمدة الحالية.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء.');
    } finally {
      setProcessingReviewId(null);
    }
  };

  const handleArchiveEntry = async (entry: CurriculumEntry) => {
    if (readOnlyDemo) return;
    setProcessingReviewId(entry.id);
    try {
      await saveCurriculumEntry({
        ...entry,
        status: 'مؤرشف',
        approvalStatus: 'archived',
        approvedForOutputs: false,
      });
      await onRefresh();
      notify('info', `تمت أرشفة الدرس "${entry.lesson}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر الأرشفة.');
    } finally {
      setProcessingReviewId(null);
    }
  };

  const handleDeleteEntry = async (entry: CurriculumEntry) => {
    if (readOnlyDemo) return;
    setProcessingReviewId(entry.id);
    try {
      await deleteCurriculumEntryById(entry.id, entry.lesson);
      await onRefresh();
      notify('success', `تم حذف "${entry.lesson}" من مركز المناهج.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حذف الدرس.');
    } finally {
      setProcessingReviewId(null);
    }
  };

  const handleRestoreVersion = async (entry: CurriculumEntry, versionNumber: number) => {
    if (readOnlyDemo) return;
    setProcessingReviewId(entry.id);
    try {
      await restoreCurriculumVersion(entry, versionNumber);
      await onRefresh();
      notify('success', `تمت استعادة الإصدار v${versionNumber} للدرس "${entry.lesson}" واعتماده.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر استعادة الإصدار.');
    } finally {
      setProcessingReviewId(null);
    }
  };

  const handleUnifiedGenerate = async () => {
    if (readOnlyDemo) {
      notify('info', 'التوليد بالذكاء الاصطناعي متاح في حساب المعلم المتصل.');
      return;
    }
    const approvedPool = curriculumEntries.filter((e) => e.approvedForOutputs);
    if (approvedPool.length === 0) {
      notify('error', 'لا توجد دروس معتمدة في مركز المناهج بعد. يرجى اعتماد درس واحد على الأقل أولاً.');
      return;
    }

    setGeneratingOutput(true);
    setGenResult(null);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/curriculum/generate-output', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          prompt: genPrompt.trim(),
          outputType: genOutputType,
          academicYear: genPrompt.trim() ? '' : selectedYear,
          educationSystem: genPrompt.trim() ? '' : selectedSystem,
          branch: selectedBranch,
          stage: genPrompt.trim() ? '' : selectedStage,
          grade: genPrompt.trim() ? '' : selectedGrade,
          term: selectedTerm,
          subject: genPrompt.trim() ? '' : selectedSubject,
          selectedEntryIds: genSelectedEntryIds,
          curriculumEntries: approvedPool.map((e) => ({
            id: e.id,
            academicYear: e.academicYear,
            educationSystem: e.educationSystem,
            branch: e.branch,
            stage: e.stage,
            grade: e.grade,
            term: e.term,
            subject: e.subject,
            unit: e.unit,
            lesson: e.lesson,
            summary: e.summary,
            objectives: e.objectives,
            keyConcepts: e.keyConcepts,
            extractedText: e.extractedText,
            activeVersionNumber: e.activeVersionNumber,
            approvedForOutputs: e.approvedForOutputs,
            sources: (e.sources || []).map((s) => ({
              id: s.id,
              title: s.title,
              domain: s.domain,
              url: s.url,
            })),
          })),
          selectedTemplateId: genTemplateId || selectedCatalogResolution.template.id,
          catalogTemplates: designCatalog.map((t) => ({
            id: t.id,
            name: t.name,
            outputType: t.outputType,
            engineTarget: t.engineTarget,
            posterMode: t.posterMode,
            themeId: t.themeId,
            applicableStages: t.applicableStages,
            applicableSystems: t.applicableSystems,
            applicableSubjects: t.applicableSubjects,
            promptInstructions: t.promptInstructions,
            visualRules: t.visualRules,
            enabled: t.enabled,
            isDefaultForType: t.isDefaultForType,
          })),
          questionCount: genQuestionCount,
          fidelityMode: genFidelityMode,
          density: genDensity,
          pageSize: genPageSize,
          includeIllustrations: genIncludeIllustrations,
          teacherName: settings.teacherName,
          phonePrimary: settings.phones[0] || '',
          phoneSecondary: settings.phones[1] || '',
        }),
      });
      const data = await safeParseJsonResponse<UnifiedGenerationResponse & { error?: string }>(resp);
      if (!resp.ok) {
        throw new Error(data.error || 'تعذر توليد المخرج.');
      }
      setGenResult(data as UnifiedGenerationResponse);
      notify('success', `تم توليد المخرج "${CATALOG_OUTPUT_TYPE_LABELS[genOutputType]}" مع ربط المنهج وقالب التصميم.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل التوليد الموحد.');
    } finally {
      setGeneratingOutput(false);
    }
  };

  const handleSaveGeneratedExam = async () => {
    if (!genResult?.examQuestions?.length) return;
    setSavingGenerated(true);
    try {
      const examId = makeId('exm');
      const totalMarks = genResult.examQuestions.reduce((acc, q) => acc + (Number(q.points) || 2), 0);
      const answerKeyItems = genResult.examQuestions.map((q) => ({
        id: q.id,
        type: q.type,
        correctAnswer: q.correctAnswer || '',
        explanation: q.explanation || '',
        points: Number(q.points) || 2,
        skill: q.skill,
        unit: q.unit,
        lesson: q.lesson,
        prompt: q.prompt,
        difficulty: q.difficulty,
      }));
      const newExam: Exam = {
        id: examId,
        title: genResult.title || `${genResult.resolvedQuery.subject || selectedSubject} — ${genResult.resolvedQuery.grade || selectedGrade}`,
        examCategory: genOutputType === 'drill' ? 'تدريب علاجي' : 'امتحان على وحدة',
        examPurpose: genOutputType === 'drill' ? 'remedial' : 'exam',
        stage: genResult.resolvedQuery.stage || selectedStage,
        grade: genResult.resolvedQuery.grade || selectedGrade,
        system: genResult.lineage.educationSystem || selectedSystem,
        subject: genResult.resolvedQuery.subject || selectedSubject,
        unit: genResult.matchedEntries[0]?.unit || '',
        lesson: genResult.matchedEntries[0]?.lesson || '',
        totalMarks,
        durationMinutes: settings.defaultExamDuration || 30,
        questionCount: genResult.examQuestions.length,
        questions: genResult.examQuestions,
        published: false,
        instructions: genResult.instructions || '',
        paperDesign: genResult.matchedTemplate?.paperDesign || settings.defaultPaperDesign || DEFAULT_PAPER_DESIGN,
        academicYear: genResult.lineage.academicYear,
        curriculumId: genResult.lineage.curriculumId,
        curriculumVersionId: genResult.lineage.curriculumVersionId,
        curriculumSourceIds: genResult.lineage.curriculumSourceIds,
        designTemplateId: genResult.lineage.designTemplateId,
        createdAt: new Date().toISOString(),
      };
      await saveExamWithSealedAnswerKey(newExam, answerKeyItems);
      await onRefresh();
      notify('success', `تم حفظ الامتحان "${newExam.title}" مع ربط الإصدار المعتمد v${genResult.lineage.curriculumVersionId}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حفظ الامتحان.');
    } finally {
      setSavingGenerated(false);
    }
  };

  const handleSaveGeneratedToBank = async () => {
    if (!genResult?.examQuestions?.length) return;
    setSavingGenerated(true);
    try {
      const now = new Date().toISOString();
      for (const q of genResult.examQuestions) {
        const qb: QuestionBankItem = {
          ...q,
          id: q.id || makeId('qb'),
          correctAnswer: q.correctAnswer || 'راجع نموذج الإجابة',
          grade: genResult.resolvedQuery.grade || selectedGrade,
          subject: genResult.resolvedQuery.subject || selectedSubject,
          sourceTitle: `${genResult.lineage.academicYear} — ${genResult.lineage.educationSystem}`,
          academicYear: genResult.lineage.academicYear,
          curriculumId: genResult.lineage.curriculumId,
          curriculumVersionId: genResult.lineage.curriculumVersionId,
          curriculumSourceIds: genResult.lineage.curriculumSourceIds,
          createdAt: now,
        };
        await saveQuestionBankItem(qb);
      }
      await onRefresh();
      notify('success', `تم حفظ ${genResult.examQuestions.length} سؤال في بنك الأسئلة بربط كامل للمنهج.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر الحفظ في بنك الأسئلة.');
    } finally {
      setSavingGenerated(false);
    }
  };

  const handleSaveGeneratedToLibrary = async (title: string, textBody: string, contentType: string) => {
    if (!genResult) return;
    setSavingGenerated(true);
    try {
      const item: LibraryItem = {
        id: makeId('lib'),
        title,
        stage: genResult.resolvedQuery.stage || selectedStage,
        grade: genResult.resolvedQuery.grade || selectedGrade,
        system: genResult.lineage.educationSystem || selectedSystem,
        subject: genResult.resolvedQuery.subject || selectedSubject,
        unit: genResult.matchedEntries[0]?.unit || '',
        lesson: genResult.matchedEntries[0]?.lesson || '',
        contentType,
        folder: `مناهج ${genResult.lineage.academicYear}`,
        extractedText: textBody,
        sharedWithStudents: false,
        academicYear: genResult.lineage.academicYear,
        curriculumId: genResult.lineage.curriculumId,
        curriculumVersionId: genResult.lineage.curriculumVersionId,
        curriculumSourceIds: genResult.lineage.curriculumSourceIds,
        designTemplateId: genResult.lineage.designTemplateId,
        createdAt: new Date().toISOString(),
      };
      await saveLibraryItem(item);
      await onRefresh();
      notify('success', `تم حفظ "${title}" في المكتبة التعليمية مع بيانات المنهج والتصميم.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر الحفظ في المكتبة.');
    } finally {
      setSavingGenerated(false);
    }
  };

  const approvedForSystemPool = useMemo(
    () => curriculumEntries.filter((e) => e.approvedForOutputs),
    [curriculumEntries]
  );

  const selectedVersionEntry = useMemo(
    () =>
      curriculumEntries.find((e) => e.id === versionEntryId) ||
      curriculumEntries[0] ||
      null,
    [curriculumEntries, versionEntryId]
  );

  const renderMindMapSvg = (map: GeneratedMindMap) => {
    const branches = map.branches || [];
    const palette = ['#0A192F', '#B91C1C', '#047857', '#B45309', '#6D28D9', '#0369A1'];
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border-2 border-[#C89B3C] bg-gradient-to-b from-[#FFFDF7] to-slate-50 dark:from-[#0A192F] dark:to-[#0D1B30] p-6 print:border-[#0A192F]">
          {/* Root Node */}
          <div className="flex flex-col items-center text-center mb-6">
            <span className="text-[11px] font-bold text-[#C89B3C] uppercase tracking-wide mb-1">
              {settings.teacherName} · الخريطة الذهنية المعتمدة
            </span>
            <div className="px-6 py-3 rounded-2xl bg-[#0A192F] text-white border-2 border-[#C89B3C] shadow-md max-w-xl">
              <h4 className="text-base sm:text-lg font-display font-bold text-[#D4AF37]">
                {map.rootLabel || map.title}
              </h4>
              {map.subtitle && <p className="text-xs text-slate-300 mt-0.5">{map.subtitle}</p>}
            </div>
            <div className="w-0.5 h-6 bg-[#C89B3C]" />
            <div className="w-3/4 h-0.5 bg-[#C89B3C]/60" />
          </div>

          {/* Branch Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {branches.map((br, bIdx) => {
              const color = br.color && /^#/.test(br.color) ? br.color : palette[bIdx % palette.length];
              return (
                <div
                  key={`${br.title}_${bIdx}`}
                  className="rounded-2xl border bg-white dark:bg-slate-900/80 shadow-sm overflow-hidden"
                  style={{ borderColor: color }}
                >
                  <div
                    className="px-4 py-2.5 text-white flex items-center justify-between gap-2"
                    style={{ backgroundColor: color }}
                  >
                    <span className="font-bold text-sm">{br.title}</span>
                    <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded-md font-bold tabular-nums">
                      {bIdx + 1}
                    </span>
                  </div>
                  {br.summary && (
                    <p className="px-4 pt-2.5 text-xs text-slate-600 dark:text-slate-300 font-medium">
                      {br.summary}
                    </p>
                  )}
                  <div className="p-3 space-y-2">
                    {(br.nodes || []).map((node, nIdx) => (
                      <div
                        key={`${node.title}_${nIdx}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-2.5"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span>{node.title}</span>
                        </p>
                        {node.details && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 pr-3.5">
                            {node.details}
                          </p>
                        )}
                        {Array.isArray(node.children) && node.children.length > 0 && (
                          <ul className="mt-1.5 pr-4 space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300 list-disc">
                            {node.children.map((ch, cIdx) => (
                              <li key={cIdx}>{ch}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 max-w-full overflow-x-clip">
      {/* Header Hero */}
      <div className="rounded-3xl bg-gradient-to-l from-[#0A192F] via-[#102544] to-[#0A192F] text-white p-5 sm:p-6 border border-[#C89B3C]/40 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4AF37] font-bold">
              <BookOpen className="w-4 h-4" />
              <span>منظومة المناهج الدراسية المصرية الشاملة</span>
              <span className="px-2 py-0.5 rounded-md bg-white/10 text-white text-[11px] tabular-nums">
                معتمد: {approvedCount} · قيد المراجعة: {pendingReviewCount}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold">
              مركز المناهج الدراسية الذكي
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              تنظيم رسمي مفصول لكل نظام تعليمي (التعليم العام، الأزهر، البكالوريا المصرية والأزهرية، الدبلومة التربوية) ولكل عام دراسي، مع مراجعة واعتماد التحديثات قبل تفعيلها في الامتحانات والمراجعات والإنفوجرافيك.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDiscoverUpdates}
              disabled={discovering || autoPopulating}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C89B3C] hover:bg-[#b58931] text-[#0A192F] px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              {discovering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{discovering ? 'جاري البحث وسحب المصادر الرسمية...' : 'تحديث المناهج الدراسية الآن'}</span>
            </button>

            <button
              type="button"
              onClick={handleQuickAutoPopulate}
              disabled={autoPopulating || discovering}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60"
            >
              {autoPopulating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{autoPopulating ? 'جاري تعبئة الدروس...' : 'تعبئة تلقائية ذكية (دروس جاهزة)'}</span>
            </button>

            <button
              type="button"
              onClick={() => openManualModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2.5 text-xs font-bold transition-colors"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إضافة / رفع درس يدوياً</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSchedulePanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3 py-2.5 text-xs font-semibold transition-colors"
            >
              <Clock className="w-4 h-4 text-[#D4AF37]" />
              <span>الجدولة الدورية</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 pt-4 border-t border-white/15">
          {[
            { id: 'approved_browser' as HubSubTab, label: 'مستعرض المناهج المعتمد', icon: BookOpen, badge: approvedBrowserEntries.length },
            { id: 'review_queue' as HubSubTab, label: 'طابور المراجعة والاعتماد', icon: GitCompare, badge: pendingReviewCount },
            { id: 'versions_runs' as HubSubTab, label: 'الإصدارات وسجل التحديثات', icon: History, badge: syncRuns.length },
            { id: 'unified_generator' as HubSubTab, label: 'المولد الموحد (المناهج + الكتالوج)', icon: Sparkles },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#C89B3C] text-[#0A192F]'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {typeof t.badge === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                      active ? 'bg-[#0A192F]/15 text-[#0A192F]' : 'bg-black/25 text-[#D4AF37]'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Periodic Schedule Panel */}
      {showSchedulePanel && (
        <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#C89B3C]" />
              <span>إعدادات الجدولة الدورية لفحص وتحديث المناهج</span>
            </h3>
            <button type="button" onClick={() => setShowSchedulePanel(false)} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleDraft.enabled}
                onChange={(e) => setScheduleDraft((p) => ({ ...p, enabled: e.target.checked }))}
              />
              <span className="font-bold">تفعيل الفحص الدوري التلقائي</span>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">فترة التكرار</span>
              <select
                value={scheduleDraft.intervalDays}
                onChange={(e) =>
                  setScheduleDraft((p) => ({
                    ...p,
                    intervalDays: Number(e.target.value) as 7 | 14 | 30 | 90,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value={7}>كل 7 أيام (أسبوعياً)</option>
                <option value={14}>كل 14 يوماً</option>
                <option value={30}>كل 30 يوماً (شهرياً)</option>
                <option value={90}>كل 90 يوماً (فصلياً)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 font-semibold">العام الدراسي الافتراضي للفحص</span>
              <select
                value={scheduleDraft.defaultAcademicYear}
                onChange={(e) => setScheduleDraft((p) => ({ ...p, defaultAcademicYear: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                {academicYearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={scheduleDraft.autoFlagDiffsOnly}
                onChange={(e) => setScheduleDraft((p) => ({ ...p, autoFlagDiffsOnly: e.target.checked }))}
              />
              <span>إيداع الفروقات في طابور المراجعة فقط (عدم الكتابة التلقائية فوق المنهج المعتمد)</span>
            </label>
            <button
              type="button"
              disabled={savingSchedule}
              onClick={handleSaveSchedule}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 font-bold"
            >
              <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{savingSchedule ? 'جاري الحفظ...' : 'حفظ الجدولة'}</span>
            </button>
          </div>
        </div>
      )}

      {lastDiscoverNotice && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="font-semibold">{lastDiscoverNotice}</span>
          <button type="button" onClick={() => setLastDiscoverNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Strict System + Academic Year + Cascading Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-4 shadow-sm">
        {/* Isolated System Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 ml-1">
              النظام التعليمي:
            </span>
            {educationSystemOptions.map((sys) => {
              const active = selectedSystem === sys;
              return (
                <button
                  key={sys}
                  type="button"
                  onClick={() => handleSelectSystem(sys)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                  }`}
                >
                  {sys}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowAddSystem((v) => !v)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-dashed border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37]"
            >
              + نظام جديد
            </button>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>الأنظمة مفصولة تماماً — لا اختلاط بين العام والأزهر والبكالوريا</span>
          </span>
        </div>

        {showAddSystem && (
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <input
              type="text"
              value={newSystemInput}
              onChange={(e) => setNewSystemInput(e.target.value)}
              placeholder="اسم النظام التعليمي الجديد (مثال: التعليم الفني / STEM / نظام حديث)..."
              className="flex-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5"
            />
            <button
              type="button"
              onClick={handleAddEducationSystem}
              className="rounded-xl bg-[#0A192F] text-white px-4 py-1.5 font-bold"
            >
              حفظ النظام
            </button>
          </div>
        )}

        {/* Hierarchy Dropdowns */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-semibold">العام الدراسي</span>
              <button
                type="button"
                onClick={() => setShowAddYear((v) => !v)}
                className="text-[10px] font-bold text-[#C89B3C] hover:underline"
              >
                + عام
              </button>
            </div>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
            >
              {academicYearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-slate-500 font-semibold block">الشعبة / المسار</span>
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
            >
              {CURRICULUM_BRANCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-slate-500 font-semibold block">المرحلة الدراسية</span>
            <select
              value={selectedStage}
              onChange={(e) => handleSelectStage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
            >
              {compatibleStages.map((s) => (
                <option key={s.stage} value={s.stage}>
                  {s.stage}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-slate-500 font-semibold block">الصف الدراسي</span>
            <select
              value={selectedGrade}
              onChange={(e) => setSelectedGrade(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
            >
              {gradesForStage.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-slate-500 font-semibold block">الفصل الدراسي</span>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
            >
              {CURRICULUM_TERMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-slate-500 font-semibold block">المادة</span>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-bold"
            >
              {subjectOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showAddYear && (
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <input
              type="text"
              value={newYearInput}
              onChange={(e) => setNewYearInput(e.target.value)}
              placeholder="أضف عاماً دراسياً (مثال: 2028 / 2029)..."
              className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5"
            />
            <button
              type="button"
              onClick={handleAddAcademicYear}
              className="rounded-xl bg-[#0A192F] text-white px-4 py-1.5 font-bold"
            >
              إضافة العام الدراسي
            </button>
          </div>
        )}

        {/* Custom Discover Search Hints / Official URLs Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
          <button
            type="button"
            onClick={() => setShowDiscoverOptions((v) => !v)}
            className="text-slate-600 dark:text-slate-300 hover:text-[#C89B3C] font-semibold flex items-center gap-1"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{showDiscoverOptions ? 'إخفاء خيارات البحث المتقدمة' : 'تخصيص روابط رسمية أو كلمات بحث قبل التحديث'}</span>
          </button>

          {subTab === 'approved_browser' && (
            <label className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={showAllGradesInSystem}
                onChange={(e) => setShowAllGradesInSystem(e.target.checked)}
              />
              <span>عرض جميع صفوف ومواد نظام ({selectedSystem}) للعام ({selectedYear})</span>
            </label>
          )}
        </div>

        {showDiscoverOptions && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">كلمات توجيه للبحث الرسمي (اختياري)</span>
              <input
                type="text"
                value={customSearchHints}
                onChange={(e) => setCustomSearchHints(e.target.value)}
                placeholder="مثال: خطة توزيع المنهج المعدلة أو كتاب الوزارة PDF..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">روابط مباشرة رسمية (moe.gov.eg / azhar.eg / PDF — رابط بكل سطر)</span>
              <textarea
                rows={2}
                value={customUrlsText}
                onChange={(e) => setCustomUrlsText(e.target.value)}
                placeholder="https://elearning.moe.gov.eg/..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-[11px]"
                dir="ltr"
              />
            </label>
          </div>
        )}
      </div>

      {/* TAB 1: Approved Curriculum Browser */}
      {subTab === 'approved_browser' && (
        <div className="space-y-4">
          <CurriculumCompletenessPanel
            academicYear={selectedYear}
            educationSystem={selectedSystem}
            stage={selectedStage}
            grade={selectedGrade}
            subject={selectedSubject}
            curriculumEntries={curriculumEntries}
            libraryItems={libraryItems}
            curriculumNotebooks={curriculumNotebooks}
            onOpenProductionCenter={onOpenProductionCenter}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الدرس، الوحدة، المادة، أو المفهوم..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] pr-9 pl-3 py-2 text-xs"
              />
            </div>
            <div className="text-xs text-slate-500 font-semibold">
              عدد الدروس المعتمدة الجاهزة للتوليد: <span className="text-[#0A192F] dark:text-[#D4AF37] font-bold">{approvedBrowserEntries.length}</span>
            </div>
          </div>

          {approvedBrowserEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] p-10 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-[#C89B3C] mx-auto" />
              <h3 className="text-base font-bold">
                لا توجد دروس معتمدة في ({selectedSystem}) للعام ({selectedYear}) بعد
              </h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                اضغط على "تحديث المناهج الدراسية الآن" لسحب المنهج الرسمي وفحصه، أو اضغط "إضافة / رفع درس يدوياً" لرفع كتاب أو ملخص PDF/Word واعتماده فوراً.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleDiscoverUpdates}
                  disabled={discovering}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>تحديث من المصادر الرسمية</span>
                </button>
                <button
                  type="button"
                  onClick={() => openManualModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] px-4 py-2 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>رفع / إضافة درس يدوياً</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {approvedBrowserEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm hover:border-[#C89B3C] transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-[#0A192F] text-[#D4AF37] font-bold">
                          v{entry.activeVersionNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                          معتمد للمخرجات
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                          {entry.grade} · {entry.subject}
                        </span>
                        <span className="text-slate-500">{entry.term}</span>
                      </div>
                      <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                        {entry.unit} — {entry.lesson}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openManualModal(entry)}
                        title="تعديل الدرس"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] text-slate-600 dark:text-slate-300"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVersionEntryId(entry.id);
                          setSubTab('versions_runs');
                        }}
                        title="سجل الإصدارات"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] text-slate-600 dark:text-slate-300"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {entry.summary && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {entry.summary}
                    </p>
                  )}

                  {entry.keyConcepts?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {entry.keyConcepts.slice(0, 6).map((c, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Official Sources Citations */}
                  {entry.sources?.length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-2.5 space-y-1 text-[11px]">
                      <span className="font-bold text-slate-500 block">المصادر الموثقة:</span>
                      {entry.sources.slice(0, 3).map((src) => (
                        <div key={src.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-slate-700 dark:text-slate-300 truncate max-w-[260px]">
                            {src.title} ({TIER_LABEL[src.tier] || src.domain})
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                              {src.reliabilityScore}%
                            </span>
                            {src.url && (
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-400 hover:underline"
                              >
                                <span>رابط</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Production Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onCreateExamFromCurriculum(entry)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold hover:bg-[#13294b]"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>إنشاء امتحان</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const matchedTpl = selectTemplateForTask(designCatalog, {
                          outputType: 'infographic',
                          stage: entry.stage,
                          system: entry.educationSystem,
                          subject: entry.subject,
                        }).template;
                        onLaunchPoster({
                          title: `${entry.lesson} — ${entry.unit}`,
                          rawText: `${entry.unit}: ${entry.lesson}\n\nالملخص:\n${entry.summary}\n\nالنص المعتمد:\n${entry.extractedText}`,
                          mode: matchedTpl.posterMode || 'infographic_split',
                          themeId: matchedTpl.themeId,
                          subject: entry.subject,
                          grade: entry.grade,
                          stage: entry.stage,
                          system: entry.educationSystem,
                          academicYear: entry.academicYear,
                          curriculumId: entry.id,
                          curriculumVersionId: entry.activeVersionNumber,
                          curriculumSourceIds: (entry.sources || []).map((s) => s.id),
                          designTemplateId: matchedTpl.id,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#C89B3C]/15 text-[#0A192F] dark:text-[#D4AF37] border border-[#C89B3C]/40 px-3 py-1.5 font-bold"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>بوستر / إنفوجرافيك</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGenSelectedEntryIds([entry.id]);
                        setGenOutputType('mind_map');
                        setSubTab('unified_generator');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C]"
                    >
                      <Network className="w-3.5 h-3.5 text-purple-600" />
                      <span>خريطة ذهنية / توليد</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Review & Approval Queue (All 11 statuses + Side-by-Side Diff) */}
      {subTab === 'review_queue' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3 flex flex-wrap items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#C89B3C] ml-1" />
            <button
              type="button"
              onClick={() => setQueueStatusFilter('all_pending')}
              className={`px-2.5 py-1 rounded-lg font-bold border ${
                queueStatusFilter === 'all_pending'
                  ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              قيد المراجعة والفروقات ({reviewQueueEntries.length})
            </button>
            {ALL_CURRICULUM_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setQueueStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg font-semibold border ${
                  queueStatusFilter === st
                    ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {reviewQueueEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold">لا توجد عناصر مطابقة في طابور المراجعة لهذا الفلتر</p>
              <p className="text-xs text-slate-500">
                تظهر هنا الدروس الجديدة المكتشفة، الفروقات عن النسخة السابقة، أو الملفات التي تعذر العثور عليها لمراجعتها قبل الاعتماد.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviewQueueEntries.map((entry) => {
                const isExpanded = activeReviewId === entry.id;
                const hasDiff = Boolean(entry.pendingDraft && entry.approvedForOutputs);
                const busy = processingReviewId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`px-2.5 py-0.5 rounded-lg border font-bold ${STATUS_BADGE_COLORS[entry.status]}`}>
                            {entry.status}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-semibold">
                            {entry.academicYear} · {entry.educationSystem}
                          </span>
                          <span className="text-slate-500">
                            {entry.grade} · {entry.subject}
                          </span>
                          {entry.approvedForOutputs && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                              النسخة المفعّلة حالياً: v{entry.activeVersionNumber}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-display font-bold">
                          {entry.unit} — {entry.lesson}
                        </h3>
                        {entry.missingReason && (
                          <p className="text-xs text-red-700 dark:text-red-300 flex items-center gap-1 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{entry.missingReason}</span>
                          </p>
                        )}
                        {entry.diffReport?.summary && (
                          <p className="text-xs text-orange-700 dark:text-orange-300 font-semibold">
                            {entry.diffReport.summary}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => (isExpanded ? setActiveReviewId(null) : openReviewInspector(entry))}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold"
                        >
                          <GitCompare className="w-3.5 h-3.5 text-[#C89B3C]" />
                          <span>{isExpanded ? 'إخفاء المعاينة' : 'فحص ومقارنة النص'}</span>
                        </button>

                        {!isExpanded && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleApproveReviewItem(entry)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-1.5 font-bold disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>اعتماد وتفعيل</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleArchiveEntry(entry)}
                          title="أرشفة"
                          className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-700"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteEntry(entry)}
                          title="حذف"
                          className="p-1.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                        {hasDiff && entry.diffReport && (
                          <div className="rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-300 dark:border-orange-800 p-3 space-y-1">
                            <p className="font-bold text-orange-900 dark:text-orange-200">
                              ملخص المقارنة (تشابه النص: {entry.diffReport.textSimilarityPct}%):
                            </p>
                            {entry.diffReport.addedConcepts.length > 0 && (
                              <p className="text-emerald-800 dark:text-emerald-300">
                                + مفاهيم جديدة: {entry.diffReport.addedConcepts.join('، ')}
                              </p>
                            )}
                            {entry.diffReport.removedConcepts.length > 0 && (
                              <p className="text-red-800 dark:text-red-300">
                                - مفاهيم غير موجودة بالنسخة الجديدة: {entry.diffReport.removedConcepts.join('، ')}
                              </p>
                            )}
                          </div>
                        )}

                        <div className={`grid grid-cols-1 ${hasDiff ? 'lg:grid-cols-2' : ''} gap-3`}>
                          {hasDiff && (
                            <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2">
                              <span className="font-bold text-emerald-800 dark:text-emerald-300 block">
                                النسخة المعتمدة الحالية (v{entry.activeVersionNumber}) — محمية حتى الاعتماد
                              </span>
                              <p className="font-semibold text-slate-700 dark:text-slate-200">{entry.summary}</p>
                              <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600 dark:text-slate-300 max-h-60 overflow-y-auto">
                                {entry.extractedText}
                              </pre>
                            </div>
                          )}

                          <div className="rounded-xl border border-amber-300 bg-amber-50/30 dark:bg-slate-900 p-3 space-y-2.5">
                            <span className="font-bold text-amber-800 dark:text-amber-300 block">
                              {hasDiff ? 'المسودة المكتشفة الجديدة (قابلة للتعديل قبل الاعتماد)' : 'محتوى الدرس قيد المراجعة (قابل للتعديل)'}
                            </span>

                            {/* Quick Re-Fetch URL */}
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={reviewUrlFetch}
                                onChange={(e) => setReviewUrlFetch(e.target.value)}
                                placeholder="لصق رابط PDF/صفحة رسمية لإعادة الاستخراج..."
                                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-mono text-[11px]"
                                dir="ltr"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleFetchUrlInReview(entry)}
                                className="rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold"
                              >
                                سحب الرابط
                              </button>
                            </div>

                            <label className="block space-y-1">
                              <span className="text-slate-500 font-semibold">الملخص</span>
                              <textarea
                                rows={2}
                                value={reviewSummaryOverride}
                                onChange={(e) => setReviewSummaryOverride(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="text-slate-500 font-semibold">النص المستخرج الكامل</span>
                              <textarea
                                rows={7}
                                value={reviewTextOverride}
                                onChange={(e) => setReviewTextOverride(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 leading-relaxed"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="text-slate-500 font-semibold">ملاحظات المراجعة (اختياري)</span>
                              <input
                                type="text"
                                value={reviewNotes}
                                onChange={(e) => setReviewNotes(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5"
                              />
                            </label>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {hasDiff && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRejectDraftKeepApproved(entry)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 text-red-700 px-4 py-2 font-bold"
                            >
                              <X className="w-4 h-4" />
                              <span>رفض التحديث وإبقاء المعتمد الحالي</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleApproveReviewItem(entry)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2 font-bold"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>اعتماد المنهج وتفعيله للمخرجات</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Version History & Sync Runs */}
      {subTab === 'versions_runs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Version History & Rollback */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <History className="w-4 h-4 text-[#C89B3C]" />
                <span>سجل إصدارات الدرس والاستعادة (Rollback)</span>
              </h3>
            </div>

            <select
              value={selectedVersionEntry?.id || ''}
              onChange={(e) => setVersionEntryId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
            >
              {curriculumEntries.length === 0 ? (
                <option value="">لا توجد دروس مسجلة بعد</option>
              ) : (
                curriculumEntries.map((e) => (
                  <option key={e.id} value={e.id}>
                    [{e.academicYear} · {e.educationSystem}] {e.grade} — {e.lesson} (v{e.activeVersionNumber})
                  </option>
                ))
              )}
            </select>

            {selectedVersionEntry ? (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {(selectedVersionEntry.versions || []).length === 0 ? (
                  <p className="text-xs text-slate-500 p-4 text-center">
                    الإصدار النشط الحالي هو v{selectedVersionEntry.activeVersionNumber}. عند اعتماد أي تحديث ستُحفظ النسخ السابقة هنا للاستعادة في أي وقت.
                  </p>
                ) : (
                  [...(selectedVersionEntry.versions || [])]
                    .sort((a, b) => b.versionNumber - a.versionNumber)
                    .map((ver) => {
                      const isActive = ver.versionNumber === selectedVersionEntry.activeVersionNumber;
                      return (
                        <div
                          key={ver.versionNumber}
                          className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                            isActive
                              ? 'border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-[#0A192F] text-[#D4AF37] font-bold">
                                v{ver.versionNumber}
                              </span>
                              <span className="font-bold">{ver.lesson}</span>
                              {isActive && (
                                <span className="text-[10px] font-bold text-emerald-700">الإصدار المفعّل حالياً</span>
                              )}
                            </div>
                            {!isActive && (
                              <button
                                type="button"
                                onClick={() => handleRestoreVersion(selectedVersionEntry, ver.versionNumber)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] px-2.5 py-1 font-bold"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>استعادة هذه النسخة</span>
                              </button>
                            )}
                          </div>
                          {ver.diffSummary && <p className="text-slate-600 dark:text-slate-300">{ver.diffSummary}</p>}
                          <p className="text-[10px] text-slate-400">
                            تاريخ اللقطة: {ver.createdAt.slice(0, 16).replace('T', ' ')} · المصادر: {ver.sourcesCount}
                          </p>
                        </div>
                      );
                    })
                )}
              </div>
            ) : null}

            {selectedVersionEntry && (
              <CurriculumVersionDiffViewer entry={selectedVersionEntry} />
            )}
          </div>

          {/* Sync Runs Audit */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[#C89B3C]" />
              <span>سجل عمليات البحث والتحديث الدورية</span>
            </h3>
            {syncRuns.length === 0 ? (
              <p className="text-xs text-slate-500 p-6 text-center">
                لم تُنفّذ أي دورة فحص بعد. اضغط "تحديث المناهج الدراسية الآن" لتشغيل أول فحص من المصادر الرسمية.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {syncRuns.map((run) => (
                  <div
                    key={run.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {run.educationSystem} · {run.academicYear}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {run.createdAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {run.grade} — {run.subject} | مستخرج: <b>{run.foundCount}</b> · فروقات: <b>{run.diffCount}</b> · مفقود/مراجعة: <b>{run.missingCount}</b>
                    </p>
                    {run.notes && <p className="text-[11px] text-slate-500">{run.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Unified Curriculum + Design Catalog Generator */}
      {subTab === 'unified_generator' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#C89B3C]" />
                  <span>المولّد الذكي الموحّد (ربط المنهج المعتمد + كتالوج التصميم)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  اكتب طلباً طبيعياً أو اختر المنهج ونوع المخرج ليقوم المحرك بالربط التلقائي بين الدروس المعتمدة وأقرب قالب في كتالوج التصميم.
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                دروس معتمدة متاحة: {approvedForSystemPool.length}
              </span>
            </div>

            {/* Natural Language Prompt + Example Chips */}
            <div className="space-y-2">
              <textarea
                rows={2}
                value={genPrompt}
                onChange={(e) => setGenPrompt(e.target.value)}
                placeholder="مثال: أنشئ مراجعة نهائية لمنهج الصف الثاني الإعدادي، دراسات اجتماعية، العام الدراسي 2026 / 2027..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm focus:ring-2 focus:ring-[#C89B3C] outline-none"
              />
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  `أنشئ مراجعة نهائية لمنهج ${selectedGrade}، ${selectedSubject}، ${selectedYear}`,
                  `صمم امتحان شامل من الدروس المعتمدة في ${selectedSubject} (${selectedSystem})`,
                  `اصنع خريطة ذهنية مركزة للوحدة الأولى مادة ${selectedSubject}`,
                  `لخّص ${selectedSubject} في إنفوجرافيك مصوّر بأسلوب ${selectedSystem}`,
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setGenPrompt(sample)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#C89B3C] text-slate-600 dark:text-slate-300"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="font-bold text-slate-600 dark:text-slate-300">نوع المخرج المطلوب (13 نوعاً)</span>
                <select
                  value={genOutputType}
                  onChange={(e) => setGenOutputType(e.target.value as CatalogOutputType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                >
                  {ALL_CATALOG_OUTPUT_TYPES.map((ot) => (
                    <option key={ot} value={ot}>
                      {CATALOG_OUTPUT_TYPE_LABELS[ot]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-bold text-slate-600 dark:text-slate-300">قالب التصميم (كتالوج التصميم)</span>
                <select
                  value={genTemplateId}
                  onChange={(e) => setGenTemplateId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option value="">
                    تلقائي من الكتالوج: {selectedCatalogResolution.template.name}
                  </option>
                  {designCatalog
                    .filter((t) => t.enabled)
                    .map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        [{CATALOG_OUTPUT_TYPE_LABELS[tpl.outputType]}] {tpl.name}
                      </option>
                    ))}
                </select>
              </label>

              {['exam', 'drill', 'worksheet'].includes(genOutputType) ? (
                <label className="space-y-1 block">
                  <span className="font-bold text-slate-600 dark:text-slate-300">عدد الأسئلة المطلوب</span>
                  <input
                    type="number"
                    min={4}
                    max={25}
                    value={genQuestionCount}
                    onChange={(e) => setGenQuestionCount(Number(e.target.value) || 8)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                  />
                </label>
              ) : (
                <label className="space-y-1 block">
                  <span className="font-bold text-slate-600 dark:text-slate-300">دقة النص وكثافة الصفحات</span>
                  <select
                    value={`${genFidelityMode}:${genDensity}`}
                    onChange={(e) => {
                      const [fm, dn] = e.target.value.split(':');
                      setGenFidelityMode(fm as PosterFidelityMode);
                      setGenDensity(dn as PosterDensityMode);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                  >
                    <option value="light_rephrase:balanced">صياغة مبسطة · توزيع ذكي شامل</option>
                    <option value="strict_original:balanced">النص الأصلي حرفياً · توزيع ذكي</option>
                    <option value="strict_original:dense">النص الأصلي حرفياً · مكثّف للصفحات</option>
                    <option value="light_rephrase:detailed">صياغة مبسطة · مفصّل مريح</option>
                  </select>
                </label>
              )}

              <div className="space-y-1 flex flex-col justify-end">
                <button
                  type="button"
                  disabled={generatingOutput}
                  onClick={handleUnifiedGenerate}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#13294b] text-white px-4 py-2.5 text-sm font-bold disabled:opacity-60"
                >
                  {generatingOutput ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                  )}
                  <span>{generatingOutput ? 'جاري التوليد الموثق...' : 'توليد المخرج الآن'}</span>
                </button>
              </div>
            </div>

            {!['exam', 'drill', 'worksheet', 'mind_map'].includes(genOutputType) && (
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
                <label className="flex items-center gap-1.5 font-bold">
                  <span>مقاس البوستر:</span>
                  <select
                    value={genPageSize}
                    onChange={(e) => setGenPageSize(e.target.value as PosterPageSize)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                  >
                    <option value="a4_portrait">A4 عمودي قياسي</option>
                    <option value="compact_a4">A4 مضغوط عالي السعة</option>
                    <option value="wide_slide">شريحة عريضة أفقية</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genIncludeIllustrations}
                    onChange={(e) => setGenIncludeIllustrations(e.target.checked)}
                    className="rounded accent-[#0A192F]"
                  />
                  <span>تضمين الرسوم التوضيحية داخل البطاقات</span>
                </label>
              </div>
            )}

            {/* Active Catalog Match Banner */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[#C89B3C]" />
                <span>القالب المختار تلقائياً: <b>{selectedCatalogResolution.template.name}</b></span>
              </span>
              <span className="text-[11px] text-slate-500">{selectedCatalogResolution.matchReason}</span>
            </div>

            {/* Optional Multi-Lesson Picker */}
            {approvedForSystemPool.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600 dark:text-slate-300">
                    تحديد دروس معينة (اختياري — اتركه فارغاً ليختار الذكاء الاصطناعي حسب النص والفلاتر):
                  </span>
                  {genSelectedEntryIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setGenSelectedEntryIds([])}
                      className="text-[11px] text-red-600 font-bold"
                    >
                      مسح التحديد ({genSelectedEntryIds.length})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1">
                  {approvedForSystemPool.map((e) => {
                    const checked = genSelectedEntryIds.includes(e.id);
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() =>
                          setGenSelectedEntryIds((prev) =>
                            checked ? prev.filter((id) => id !== e.id) : [...prev, e.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] border font-semibold transition-colors ${
                          checked
                            ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C] font-bold'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {e.grade} · {e.subject}: {e.lesson} (v{e.activeVersionNumber})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Generated Result Display */}
          {genResult && (
            <div className="rounded-2xl border-2 border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-5 space-y-4 shadow-md">
              {/* Lineage Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                      العام: {genResult.lineage.academicYear}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#0A192F] text-[#D4AF37] font-bold">
                      {genResult.lineage.educationSystem} · إصدار المنهج v{genResult.lineage.curriculumVersionId}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold">
                      القالب: {genResult.lineage.designTemplateName}
                    </span>
                    <span className="text-slate-500">
                      الدروس المستخدمة: {genResult.lineage.matchedEntryCount}
                    </span>
                  </div>
                  <h3 className="text-base font-display font-bold">
                    {genResult.title || genResult.mindMap?.title || genResult.posterBlueprint?.title || 'المخرج المولّد'}
                  </h3>
                </div>
              </div>

              {/* Exam / Drill / Worksheet Result */}
              {Array.isArray(genResult.examQuestions) && genResult.examQuestions.length > 0 && (
                <div className="space-y-3">
                  <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
                    {genResult.examQuestions.map((q, i) => (
                      <div
                        key={q.id || i}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1.5 bg-slate-50/50 dark:bg-slate-900/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                            س{i + 1} ({q.type}) — {q.points} درجة
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {q.unit} · {q.lesson}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900 dark:text-white text-sm">{q.prompt}</p>
                        {q.options?.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                            {q.options.map((opt, oIdx) => (
                              <div
                                key={oIdx}
                                className={`px-2.5 py-1 rounded-lg border ${
                                  opt === q.correctAnswer
                                    ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 font-bold'
                                    : 'border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {['أ', 'ب', 'ج', 'د'][oIdx] || oIdx + 1}) {opt}
                              </div>
                            ))}
                          </div>
                        )}
                        {q.correctAnswer && (
                          <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            الإجابة النموذجية: {q.correctAnswer}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      disabled={savingGenerated}
                      onClick={handleSaveGeneratedExam}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#D4AF37]" />
                      <span>حفظ كامتحان رسمي بالمنصة</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingGenerated}
                      onClick={handleSaveGeneratedToBank}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-bold"
                    >
                      <Save className="w-4 h-4" />
                      <span>إضافة الأسئلة لبنك الأسئلة</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Mind Map Result */}
              {genResult.mindMap && (
                <div className="space-y-3">
                  {renderMindMapSvg(genResult.mindMap)}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold"
                    >
                      <Printer className="w-4 h-4" />
                      <span>طباعة / حفظ كـ PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingGenerated}
                      onClick={() =>
                        handleSaveGeneratedToLibrary(
                          genResult.mindMap?.title || 'خريطة ذهنية معتمدة',
                          genResult.markdownSummary || JSON.stringify(genResult.mindMap, null, 2),
                          'ملخص'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                    >
                      <Save className="w-4 h-4 text-[#D4AF37]" />
                      <span>حفظ الخريطة في المكتبة التعليمية</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Visual Poster Blueprint / Summary / Revision Result */}
              {genResult.posterBlueprint && (
                <div className="space-y-3">
                  {(genResult.auditReport || genResult.posterBlueprint.auditReport) && (() => {
                    const audit = (genResult.auditReport || genResult.posterBlueprint!.auditReport)!;
                    return (
                      <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-emerald-900 dark:text-emerald-200">
                            تقرير التحقق الفعلي: تغطية {audit.distributionRatioPct}% ({audit.distributedFactsCount} / {audit.totalImportantFactsCount} حقيقة)
                          </span>
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                            {audit.generatedPageCount} صفحات · أرقام وتواريخ محفوظة: {audit.preservedSourceAnchorsCount}/{audit.totalSourceAnchorsCount}
                          </span>
                        </div>
                        {audit.missingItems.length > 0 && (
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                            تنبيه: يوجد {audit.missingItems.length} عنصر يحتاج مراجعة في الاستوديو.
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {genResult.markdownSummary && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 text-xs leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">
                      {genResult.markdownSummary}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {genResult.posterBlueprint.pages.map((pg, idx) => (
                      <div
                        key={pg.id || idx}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                            صفحة {pg.pageNumber}: {pg.ribbonTitle}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            {pg.sections.length} أقسام بصرية
                          </span>
                        </div>
                        <p className="font-semibold">{pg.heroTitle}</p>
                        <ul className="list-disc pr-4 text-[11px] text-slate-600 dark:text-slate-300">
                          {pg.sections.slice(0, 4).map((sec, sIdx) => (
                            <li key={sIdx}>{sec.title}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchPoster({
                          title: genResult.posterBlueprint!.title,
                          rawText: genResult.markdownSummary || genResult.posterBlueprint!.title,
                          mode: genResult.matchedTemplate?.posterMode || 'final_revision',
                          themeId: genResult.posterBlueprint!.themeId,
                          subject: genResult.posterBlueprint!.subject,
                          grade: genResult.posterBlueprint!.grade,
                          stage: genResult.posterBlueprint!.stage,
                          system: genResult.lineage.educationSystem,
                          academicYear: genResult.lineage.academicYear,
                          curriculumId: genResult.lineage.curriculumId,
                          curriculumVersionId: genResult.lineage.curriculumVersionId,
                          curriculumSourceIds: genResult.lineage.curriculumSourceIds,
                          designTemplateId: genResult.lineage.designTemplateId,
                          fidelityMode: genFidelityMode,
                          pageSize: genPageSize,
                          includeIllustrations: genIncludeIllustrations,
                          blueprint: genResult.posterBlueprint,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-5 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>فتح في استوديو البوسترات وتصدير كصور PNG/PDF</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingGenerated}
                      onClick={() =>
                        handleSaveGeneratedToLibrary(
                          genResult.posterBlueprint!.title,
                          genResult.markdownSummary || genResult.posterBlueprint!.title,
                          genResult.outputType === 'final_revision' ? 'مراجعة' : 'ملخص'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold"
                    >
                      <FileText className="w-4 h-4 text-[#D4AF37]" />
                      <span>حفظ النص في المكتبة التعليمية</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Manual Add / Edit / Upload Lesson Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0D1B30] border border-[#C89B3C]/50 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-display font-bold">
                  {editingEntryId ? 'تعديل بيانات درس بالمنهج' : 'إضافة أو استيراد درس رسمي للمنهج'}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedYear} · {selectedSystem} · {selectedGrade} · {selectedSubject}
                </p>
              </div>
              <button type="button" onClick={() => setManualModalOpen(false)} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official URL or File Upload Fetch */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 text-xs">
              <span className="font-bold text-[#0A192F] dark:text-[#D4AF37] block">
                استخراج تلقائي من رابط رسمي أو رفع ملف (PDF / Word / نص)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={manualSourceTitle}
                  onChange={(e) => setManualSourceTitle(e.target.value)}
                  placeholder="اسم المصدر (اختياري)"
                  className="w-full sm:w-44 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5"
                />
                <input
                  type="text"
                  value={manualSourceUrl}
                  onChange={(e) => setManualSourceUrl(e.target.value)}
                  placeholder="https://elearning.moe.gov.eg/..."
                  className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-mono text-[11px]"
                  dir="ltr"
                />
                <button
                  type="button"
                  disabled={fetchingSource}
                  onClick={handleFetchUrlIntoManual}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3.5 py-1.5 font-bold"
                >
                  {fetchingSource ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-[#D4AF37]" />}
                  <span>جلب واستخراج</span>
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-1.5 font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع PDF/Word</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleUploadFileIntoManual(f);
                    }}
                  />
                </label>
              </div>
              {manualSources.length > 0 && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  المصادر المربوطة: {manualSources.map((s) => `${s.title} (${s.reliabilityScore}%)`).join(' | ')}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold">اسم الوحدة *</span>
                <input
                  type="text"
                  value={manualUnit}
                  onChange={(e) => setManualUnit(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold">اسم الدرس *</span>
                <input
                  type="text"
                  value={manualLesson}
                  onChange={(e) => setManualLesson(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold">ترتيب الدرس</span>
                <input
                  type="number"
                  min={1}
                  value={manualLessonOrder}
                  onChange={(e) => setManualLessonOrder(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold">أهداف الدرس (هدف بكل سطر)</span>
                <textarea
                  rows={3}
                  value={manualObjectivesText}
                  onChange={(e) => setManualObjectivesText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold">المفاهيم والمصطلحات (افصل بفاصلة)</span>
                <textarea
                  rows={3}
                  value={manualConceptsText}
                  onChange={(e) => setManualConceptsText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-bold">ملخص مركّز للدرس</span>
              <textarea
                rows={2}
                value={manualSummary}
                onChange={(e) => setManualSummary(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold">النص التفصيلي المعتمد للدرس</span>
              <textarea
                rows={6}
                value={manualExtractedText}
                onChange={(e) => setManualExtractedText(e.target.value)}
                placeholder="الصق نص الدرس أو استخدم السحب من PDF/رابط أعلاه..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 leading-relaxed"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualApproveNow}
                  onChange={(e) => setManualApproveNow(e.target.checked)}
                />
                <span>اعتماد الدرس وتفعيله للمخرجات مباشرة بعد الحفظ</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={savingManual}
                  onClick={handleSaveManualEntry}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 font-bold disabled:opacity-60"
                >
                  <Save className="w-4 h-4 text-[#D4AF37]" />
                  <span>{savingManual ? 'جاري الحفظ...' : 'حفظ الدرس'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
